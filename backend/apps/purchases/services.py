from decimal import Decimal
from django.db import transaction
from django.db.models import F, Max
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import log_action
from apps.catalog.models import Product
from apps.inventory.models import InventoryMovement
from apps.sync.services import enqueue_outbox
from .models import Supplier, PurchaseOrder, PurchaseOrderLine, GoodsReceipt, GoodsReceiptLine

Q3 = Decimal('0.001')
Q2 = Decimal('0.01')


def q3(v):
    return Decimal(v).quantize(Q3)


def q2(v):
    return Decimal(v).quantize(Q2)


def _next_number(company_id, model, field_name, prefix):
    last = model.objects.filter(company_id=company_id).aggregate(m=Max(field_name))['m']
    n = 1
    if last:
        try:
            n = int(str(last).split('-')[-1]) + 1
        except Exception:
            n = model.objects.filter(company_id=company_id).count() + 1
    return f"{prefix}-{n:06d}"


def _recalc_po(order: PurchaseOrder):
    subtotal = Decimal('0.00')
    for line in order.lines.all():
        subtotal += q2(Decimal(line.qty_ordered) * Decimal(line.unit_cost))
        line.line_total = q2(Decimal(line.qty_ordered) * Decimal(line.unit_cost))
        line.save(update_fields=['line_total'])
    order.subtotal = q2(subtotal)
    order.total = q2(subtotal)
    order.save(update_fields=['subtotal', 'total', 'updated_at'])


@transaction.atomic
def create_purchase_order(*, user, company, branch, supplier, expected_date=None, notes='', idempotency_key='', lines):
    if branch.company_id != company.id:
        raise ValidationError({'branch': 'Sucursal no pertenece a la empresa.'})
    if supplier.company_id != company.id or not supplier.is_active:
        raise ValidationError({'supplier': 'Proveedor inválido o inactivo.'})
    idempotency_key = (idempotency_key or '').strip()
    if idempotency_key:
        existing = PurchaseOrder.objects.filter(company=company, idempotency_key=idempotency_key).first()
        if existing:
            return existing, False
    order = PurchaseOrder.objects.create(
        company=company,
        branch=branch,
        supplier=supplier,
        order_number=_next_number(company.id, PurchaseOrder, 'order_number', 'OC'),
        status=PurchaseOrder.STATUS_DRAFT,
        expected_date=expected_date,
        notes=(notes or '').strip(),
        created_by=user,
        idempotency_key=idempotency_key,
    )
    seen = set()
    for item in (lines or []):
        product = item['product']
        if product.company_id != company.id:
            raise ValidationError({'product': 'Producto no pertenece a la empresa.'})
        if product.id in seen:
            raise ValidationError({'lines': 'Producto duplicado en la orden.'})
        seen.add(product.id)
        qty = q3(item.get('qty_ordered'))
        cost = q2(item.get('unit_cost', product.cost))
        if qty <= 0:
            raise ValidationError({'qty_ordered': 'Cantidad debe ser mayor que cero.'})
        PurchaseOrderLine.objects.create(order=order, product=product, qty_ordered=qty, qty_received=Decimal('0.000'), unit_cost=cost, line_total=q2(qty * cost))
    if not order.lines.exists():
        raise ValidationError({'lines': 'La orden debe tener al menos una línea.'})
    _recalc_po(order)
    log_action(actor=user, company=company, action='purchase.order.created', entity_type='PurchaseOrder', entity_id=order.id, after={'order_number': order.order_number, 'supplier': str(supplier.id), 'status': order.status})
    enqueue_outbox(company=company, branch=branch, entity_type='PurchaseOrder', entity_id=str(order.id), event_type='purchase.order.created', idempotency_key=f'purchase.order.created:{order.id}', payload={'order_id': str(order.id), 'order_number': order.order_number, 'status': order.status})
    return order, True


@transaction.atomic
def confirm_purchase_order(*, user, company, order: PurchaseOrder):
    order = PurchaseOrder.objects.select_for_update().get(id=order.id, company=company)
    if order.status != PurchaseOrder.STATUS_DRAFT:
        raise ValidationError({'status': 'Solo se puede confirmar una orden en borrador.'})
    if not order.lines.exists():
        raise ValidationError({'lines': 'La orden no tiene líneas.'})
    order.status = PurchaseOrder.STATUS_CONFIRMED
    order.confirmed_at = timezone.now()
    order.save(update_fields=['status', 'confirmed_at', 'updated_at'])
    log_action(actor=user, company=company, action='purchase.order.confirmed', entity_type='PurchaseOrder', entity_id=order.id, before={'status': PurchaseOrder.STATUS_DRAFT}, after={'status': order.status})
    enqueue_outbox(company=company, branch=order.branch, entity_type='PurchaseOrder', entity_id=str(order.id), event_type='purchase.order.confirmed', idempotency_key=f'purchase.order.confirmed:{order.id}', payload={'order_id': str(order.id), 'status': order.status})
    return order


@transaction.atomic
def cancel_purchase_order(*, user, company, order: PurchaseOrder):
    order = PurchaseOrder.objects.select_for_update().get(id=order.id, company=company)
    if order.status in {PurchaseOrder.STATUS_RECEIVED, PurchaseOrder.STATUS_CANCELLED}:
        raise ValidationError({'status': 'No se puede cancelar una orden recibida o ya cancelada.'})
    if order.receipts.filter(status=GoodsReceipt.STATUS_POSTED).exists():
        raise ValidationError({'status': 'No se puede cancelar una orden con recepciones confirmadas.'})
    before = order.status
    order.status = PurchaseOrder.STATUS_CANCELLED
    order.cancelled_at = timezone.now()
    order.save(update_fields=['status', 'cancelled_at', 'updated_at'])
    log_action(actor=user, company=company, action='purchase.order.cancelled', entity_type='PurchaseOrder', entity_id=order.id, before={'status': before}, after={'status': order.status})
    return order

from apps.cash.models import CashMovement, CashSession
from .models import SupplierPayable, SupplierPayableEntry, SupplierPayment, SupplierPaymentAllocation


def _payable_balance(payable: SupplierPayable) -> Decimal:
    entries = SupplierPayableEntry.objects.filter(payable=payable)
    debit = sum((e.amount for e in entries if e.entry_type == SupplierPayableEntry.TYPE_DEBIT), Decimal('0.00'))
    credit = sum((e.amount for e in entries if e.entry_type == SupplierPayableEntry.TYPE_CREDIT), Decimal('0.00'))
    return q2(Decimal(debit) - Decimal(credit))


def _refresh_payable_status(payable: SupplierPayable):
    bal = _payable_balance(payable)
    if bal <= Decimal('0.00'):
        payable.status = SupplierPayable.STATUS_PAID
    elif bal < q2(payable.total_amount):
        payable.status = SupplierPayable.STATUS_PARTIAL
    else:
        payable.status = SupplierPayable.STATUS_OPEN
    payable.save(update_fields=['status', 'updated_at'])
    return bal


@transaction.atomic
def create_payable_from_receipt(*, user, receipt: GoodsReceipt):
    receipt = GoodsReceipt.objects.select_for_update().get(id=receipt.id)
    existing = SupplierPayable.objects.filter(company=receipt.company, source_type='GOODS_RECEIPT', source_id=str(receipt.id)).first()
    if existing:
        return existing, False
    total = Decimal('0.00')
    for line in receipt.lines.select_related('purchase_order_line').all():
        total += q2(Decimal(line.qty_received) * Decimal(line.unit_cost))
    payable = SupplierPayable.objects.create(
        company=receipt.company,
        supplier=receipt.supplier,
        source_type='GOODS_RECEIPT',
        source_id=str(receipt.id),
        invoice_number=receipt.receipt_number,
        issue_date=receipt.created_at.date() if receipt.created_at else None,
        total_amount=q2(total),
        status=SupplierPayable.STATUS_OPEN,
        notes=f'Generado desde recepción {receipt.receipt_number}',
    )
    SupplierPayableEntry.objects.create(
        payable=payable,
        company=receipt.company,
        entry_type=SupplierPayableEntry.TYPE_DEBIT,
        amount=q2(total),
        reference_type='GOODS_RECEIPT',
        reference_id=str(receipt.id),
        note='Obligación por recepción',
        created_by=user,
        idempotency_key=f'payable:debit:goods-receipt:{receipt.id}',
    )
    log_action(actor=user, company=receipt.company, action='payable.created', entity_type='SupplierPayable', entity_id=payable.id, after={'total': str(payable.total_amount), 'source': 'GOODS_RECEIPT', 'source_id': str(receipt.id)})
    return payable, True


@transaction.atomic
def create_supplier_payment(*, user, company, branch, supplier, amount, method, idempotency_key, cash_session=None, reference='', notes='', allocations=None):
    if not idempotency_key or not str(idempotency_key).strip():
        raise ValidationError({'idempotency_key': 'Requerido.'})
    idempotency_key = str(idempotency_key).strip()
    amount = q2(amount)
    if amount <= 0:
        raise ValidationError({'amount': 'Monto debe ser mayor que cero.'})
    with transaction.atomic():
        existing = SupplierPayment.objects.filter(company=company, idempotency_key=idempotency_key).select_for_update().first()
        if existing:
            return existing, False
        if branch.company_id != company.id or supplier.company_id != company.id:
            raise ValidationError({'company': 'Sucursal/proveedor no pertenece a la empresa.'})
        if method == SupplierPayment.METHOD_CASH:
            if not cash_session:
                raise ValidationError({'cash_session': 'Requerida para pago en efectivo.'})
            cash_session = CashSession.objects.select_for_update().get(id=cash_session.id, company=company)
            if cash_session.status != CashSession.STATUS_OPEN:
                raise ValidationError({'cash_session': 'La sesión de caja no está abierta.'})
            if cash_session.branch_id != branch.id:
                raise ValidationError({'cash_session': 'La sesión no pertenece a la sucursal.'})

        allocs = list(allocations or [])
        if allocs:
            alloc_total = q2(sum((q2(a['amount']) for a in allocs), Decimal('0.00')))
            if alloc_total != amount:
                raise ValidationError({'allocations': 'La suma de asignaciones debe ser igual al monto del pago.'})
        else:
            # Auto-allocate FIFO to open/partial payables for this supplier.
            remaining = amount
            open_payables = SupplierPayable.objects.select_for_update().filter(
                company=company, supplier=supplier, status__in=[SupplierPayable.STATUS_OPEN, SupplierPayable.STATUS_PARTIAL]
            ).order_by('issue_date', 'created_at', 'id')
            for p in open_payables:
                if remaining <= 0:
                    break
                bal = _payable_balance(p)
                if bal <= 0:
                    continue
                take = bal if bal <= remaining else remaining
                allocs.append({'payable_id': str(p.id), 'amount': q2(take)})
                remaining = q2(remaining - take)
            if remaining > 0:
                # Unallocated remainder: allow only if there are no open payables (advance payment) by explicit reference; for MVP require full allocation.
                raise ValidationError({'allocations': 'No hay cuentas por pagar abiertas suficientes para asignar el monto. Especifique allocations.'})

        payment = SupplierPayment.objects.create(
            company=company, branch=branch, supplier=supplier, cash_session=cash_session,
            amount=amount, method=method, reference=(reference or '')[:64], notes=(notes or '').strip(),
            status=SupplierPayment.STATUS_POSTED, created_by=user, idempotency_key=idempotency_key,
        )

        if allocs:
            for a in allocs:
                payable = SupplierPayable.objects.select_for_update().get(id=a['payable_id'], company=company, supplier=supplier)
                amt = q2(a['amount'])
                bal = _payable_balance(payable)
                if amt > bal:
                    raise ValidationError({'allocations': f'Asignación excede saldo pendiente de payable {payable.id}.'})
                SupplierPaymentAllocation.objects.create(payment=payment, payable=payable, amount=amt)
                SupplierPayableEntry.objects.create(
                    payable=payable, company=company, entry_type=SupplierPayableEntry.TYPE_CREDIT, amount=amt,
                    reference_type='SUPPLIER_PAYMENT', reference_id=str(payment.id),
                    note='Pago a proveedor', created_by=user, idempotency_key=f'payable:credit:{payment.id}:{payable.id}',
                )
                _refresh_payable_status(payable)

        if method == SupplierPayment.METHOD_CASH and cash_session:
            CashMovement.objects.create(
                company=company, branch=branch, session=cash_session,
                movement_type=CashMovement.TYPE_OUT, amount=amount,
                reason=f'Pago proveedor {supplier.name}'[:255],
                reference_type='SUPPLIER_PAYMENT', reference_id=str(payment.id),
                created_by=user, idempotency_key=f'cash:supplier-payment:{payment.id}',
            )
            from apps.cash.models import CashSession as _CashSession
            _CashSession.objects.filter(id=cash_session.id).update(expected_amount=F('expected_amount') - amount)

        log_action(actor=user, company=company, action='supplier.payment.created', entity_type='SupplierPayment', entity_id=payment.id, after={'amount': str(amount), 'method': method, 'supplier': str(supplier.id)})
        return payment, True


@transaction.atomic
def void_supplier_payment(*, user, payment: SupplierPayment):
    payment = SupplierPayment.objects.select_for_update().get(id=payment.id)
    if payment.status == SupplierPayment.STATUS_VOIDED:
        return payment, False
    if payment.status != SupplierPayment.STATUS_POSTED:
        raise ValidationError({'status': 'Solo se puede anular un pago publicado.'})

    # Reverse cash impact first (fail before mutating ledger if session closed)
    if payment.method == SupplierPayment.METHOD_CASH:
        if not payment.cash_session_id:
            raise ValidationError({'cash_session': 'Pago en efectivo sin sesión de caja asociada.'})
        session = CashSession.objects.select_for_update().get(id=payment.cash_session_id)
        if session.status != CashSession.STATUS_OPEN:
            raise ValidationError({'cash_session': 'No se puede anular: la sesión de caja está cerrada. Registre un ajuste manual.'})
        CashMovement.objects.get_or_create(
            company=payment.company,
            idempotency_key=f'cash:supplier-payment:void:{payment.id}',
            defaults={
                'branch': payment.branch,
                'session': session,
                'movement_type': CashMovement.TYPE_IN,
                'amount': payment.amount,
                'reason': f'Reverso pago proveedor {payment.supplier.name}'[:255],
                'reference_type': 'SUPPLIER_PAYMENT_VOID',
                'reference_id': str(payment.id),
                'created_by': user,
            }
        )

    allocations = list(SupplierPaymentAllocation.objects.select_for_update().filter(payment=payment).select_related('payable'))
    # If somehow no allocations exist, still allow voiding the payment record (idempotent/traceable).
    for alloc in allocations:
        payable = SupplierPayable.objects.select_for_update().get(id=alloc.payable_id, company=payment.company)
        SupplierPayableEntry.objects.get_or_create(
            company=payment.company,
            idempotency_key=f'payable:debit:void:{payment.id}:{payable.id}',
            defaults={
                'payable': payable,
                'entry_type': SupplierPayableEntry.TYPE_DEBIT,
                'amount': alloc.amount,
                'reference_type': 'SUPPLIER_PAYMENT_VOID',
                'reference_id': str(payment.id),
                'note': 'Reverso de pago a proveedor',
                'created_by': user,
            }
        )
        _refresh_payable_status(payable)

    payment.status = SupplierPayment.STATUS_VOIDED
    payment.save(update_fields=['status', 'updated_at'])
    log_action(actor=user, company=payment.company, action='supplier.payment.voided', entity_type='SupplierPayment', entity_id=payment.id, after={'status': payment.status, 'amount': str(payment.amount)})
    return payment, True


def supplier_debt_summary(*, company_id, supplier_id=None):
    qs = SupplierPayable.objects.filter(company_id=company_id).exclude(status=SupplierPayable.STATUS_VOIDED)
    if supplier_id:
        qs = qs.filter(supplier_id=supplier_id)
    # compute in python (small scale) to stay DB-agnostic and reuse balance logic
    rows = {}
    for p in qs.select_related('supplier'):
        bal = _payable_balance(p)
        sid = str(p.supplier_id)
        r = rows.setdefault(sid, {'supplier_id': sid, 'supplier_name': p.supplier.name, 'total_payable': Decimal('0.00'), 'balance': Decimal('0.00'), 'open_count': 0})
        r['total_payable'] = q2(r['total_payable'] + Decimal(p.total_amount))
        r['balance'] = q2(r['balance'] + bal)
        if bal > 0:
            r['open_count'] += 1
    # serialize decimals
    out = []
    for r in rows.values():
        out.append({**r, 'total_payable': str(r['total_payable']), 'balance': str(r['balance'])})
    out.sort(key=lambda x: (Decimal(x['balance']) == 0, x['supplier_name'].lower()))
    return out


def receive_purchase_order(*, user, company, order: PurchaseOrder, idempotency_key: str, lines, notes=''):
    if not idempotency_key or not str(idempotency_key).strip():
        raise ValidationError({'idempotency_key': 'Requerido.'})
    idempotency_key = str(idempotency_key).strip()
    with transaction.atomic():
        existing = GoodsReceipt.objects.filter(company=company, idempotency_key=idempotency_key).select_for_update().first()
        if existing:
            return existing, False

        order = PurchaseOrder.objects.select_for_update().get(id=order.id, company=company)
        if order.status not in {PurchaseOrder.STATUS_CONFIRMED, PurchaseOrder.STATUS_PARTIAL}:
            raise ValidationError({'status': 'Solo se pueden recibir órdenes confirmadas o parcialmente recibidas.'})

        line_map = {str(l.id): l for l in PurchaseOrderLine.objects.select_for_update().filter(order=order).select_related('product')}
        if not line_map:
            raise ValidationError({'lines': 'La orden no tiene líneas.'})

        normalized = []
        for item in (lines or []):
            pol_id = str(item.get('purchase_order_line') or '')
            pol = line_map.get(pol_id)
            if not pol:
                raise ValidationError({'lines': f'Línea de orden inválida: {pol_id}.'})
            qty = q3(item.get('qty_received'))
            if qty <= 0:
                raise ValidationError({'qty_received': 'Cantidad recibida debe ser mayor que cero.'})
            pending = q3(Decimal(pol.qty_ordered) - Decimal(pol.qty_received))
            if qty > pending:
                raise ValidationError({'qty_received': f'Cantidad excede pendiente para {pol.product.name}. Pendiente={pending}.'})
            normalized.append((pol, qty))
        if not normalized:
            raise ValidationError({'lines': 'Debes incluir al menos una línea a recibir.'})

        receipt = GoodsReceipt.objects.create(
            company=company,
            branch=order.branch,
            supplier=order.supplier,
            purchase_order=order,
            receipt_number=_next_number(company.id, GoodsReceipt, 'receipt_number', 'RC'),
            status=GoodsReceipt.STATUS_POSTED,
            notes=(notes or '').strip(),
            received_by=user,
            idempotency_key=idempotency_key,
        )

        for pol, qty in normalized:
            product = Product.objects.select_for_update().get(id=pol.product_id, company=company)
            if not product.is_active or not product.track_inventory:
                raise ValidationError({'product': f'Producto no disponible para inventario: {product.name}.'})
            GoodsReceiptLine.objects.create(
                receipt=receipt,
                purchase_order_line=pol,
                product=product,
                qty_received=qty,
                unit_cost=pol.unit_cost,
            )
            movement = InventoryMovement.objects.create(
                company=company,
                branch=order.branch,
                product=product,
                movement_type=InventoryMovement.TYPE_IN,
                quantity=qty,
                unit_cost=pol.unit_cost,
                reference_type='PURCHASE_RECEIPT',
                reference_id=str(receipt.id),
                note=f'Recepción {receipt.receipt_number} / OC {order.order_number}',
                created_by=user,
                idempotency_key=f'goods-receipt:{receipt.id}:line:{pol.id}',
            )
            Product.objects.filter(id=product.id, company=company).update(
                stock_qty=F('stock_qty') + qty,
                cost=pol.unit_cost,  # política simple: último costo de recepción (documentado)
            )
            PurchaseOrderLine.objects.filter(id=pol.id).update(qty_received=F('qty_received') + qty)
            enqueue_outbox(company=company, branch=order.branch, entity_type='InventoryMovement', entity_id=str(movement.id), event_type='inventory.movement.created', idempotency_key=f'inventory.movement:{movement.id}', payload={'movement_id': str(movement.id), 'product_id': str(product.id), 'type': 'IN', 'quantity': str(qty), 'reference_type': 'PURCHASE_RECEIPT', 'reference_id': str(receipt.id)})

        # refresh order status
        all_lines = list(PurchaseOrderLine.objects.filter(order=order))
        fully_received = all(q3(l.qty_received) >= q3(l.qty_ordered) for l in all_lines)
        any_received = any(q3(l.qty_received) > 0 for l in all_lines)
        order.status = PurchaseOrder.STATUS_RECEIVED if fully_received else (PurchaseOrder.STATUS_PARTIAL if any_received else order.status)
        order.save(update_fields=['status', 'updated_at'])

        # Auto-create payable (CxP) for posted receipt. Idempotent by source.
        create_payable_from_receipt(user=user, receipt=receipt)

        log_action(actor=user, company=company, action='purchase.receipt.posted', entity_type='GoodsReceipt', entity_id=receipt.id, after={'receipt_number': receipt.receipt_number, 'order_id': str(order.id), 'order_status': order.status})
        enqueue_outbox(company=company, branch=order.branch, entity_type='GoodsReceipt', entity_id=str(receipt.id), event_type='purchase.receipt.posted', idempotency_key=f'purchase.receipt.posted:{receipt.id}', payload={'receipt_id': str(receipt.id), 'order_id': str(order.id), 'status': order.status})
        return receipt, True
