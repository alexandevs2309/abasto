import hashlib, json
from decimal import Decimal, ROUND_HALF_UP
from django.db import transaction
from django.utils import timezone
from django.db.models import F, Sum
from rest_framework.exceptions import ValidationError, PermissionDenied

from apps.cash.models import CashSession, CashMovement, Terminal
from apps.catalog.models import Product
from apps.inventory.models import InventoryMovement
from apps.audit.services import log_action
from apps.sync.services import enqueue_outbox
from apps.customers.models import Customer, CustomerLedgerEntry
from .models import Sale, SaleLine, Payment

Q2 = Decimal('0.01')
Q3 = Decimal('0.001')


def money(v):
    return Decimal(v).quantize(Q2, rounding=ROUND_HALF_UP)


def qty(v):
    return Decimal(v).quantize(Q3, rounding=ROUND_HALF_UP)


def _next_sale_number(company) -> str:
    """Genera número de venta concurrente-seguro por empresa.

    Usa fila de secuencia bloqueada con select_for_update dentro de la transacción.
    Evita MAX()+1. Si la secuencia es nueva, inicializa desde ventas existentes.
    """
    from django.db import IntegrityError
    from .models import SaleSequence, Sale
    try:
        with transaction.atomic():  # savepoint para recuperar IntegrityError en creación concurrente
            seq, created = SaleSequence.objects.select_for_update().get_or_create(company=company, defaults={'last_value': 0})
    except IntegrityError:
        # carrera en creación inicial: otra tx creó la fila
        seq = SaleSequence.objects.select_for_update().get(company=company)
        created = False
    if created:
        # inicialización segura para empresas con ventas previas
        last = Sale.objects.filter(company=company, sale_number__startswith='S-').order_by('-sale_number').first()
        if last:
            try:
                seq.last_value = int(last.sale_number.split('-')[-1])
            except Exception:
                seq.last_value = Sale.objects.filter(company=company).count()
    seq.last_value = seq.last_value + 1
    seq.save(update_fields=['last_value', 'updated_at'])
    return f'S-{seq.last_value:08d}' 


@transaction.atomic
def confirm_sale(*, user, data: dict) -> Sale:
    company = data['company']
    branch = data['branch']
    terminal = data['terminal']
    cash_session = data['cash_session']
    idempotency_key = (data.get('idempotency_key') or '').strip()
    if not idempotency_key:
        raise ValidationError({'idempotency_key': 'Requerido.'})

    # Idempotency: if exists, return existing only when payload matches.
    request_hash = hashlib.sha256(json.dumps({
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(cash_session.id), 'idempotency_key': idempotency_key,
        'lines': [{'product': str(l['product'].id if hasattr(l['product'],'id') else l['product']), 'quantity': str(l['quantity']), 'discount_amount': str(l.get('discount_amount') or 0)} for l in data.get('lines') or []],
        'payments': [{'method': p['method'], 'amount': str(p['amount']), 'reference': p.get('reference','')} for p in data.get('payments') or []],
    }, sort_keys=True).encode()).hexdigest()
    existing = Sale.objects.filter(company=company, idempotency_key=idempotency_key).select_for_update().first()
    if existing:
        if existing.idempotency_hash and existing.idempotency_hash != request_hash:
            raise ValidationError({'idempotency_key': 'La clave de idempotencia ya fue usada con un payload diferente.'})
        return existing

    # Validate scope/ownership
    if terminal.company_id != company.id or terminal.branch_id != branch.id:
        raise ValidationError({'terminal': 'Terminal no pertenece a empresa/sucursal.'})
    if cash_session.company_id != company.id or cash_session.branch_id != branch.id:
        raise ValidationError({'cash_session': 'Sesión no pertenece a empresa/sucursal.'})
    if cash_session.cash_register.terminal_id != terminal.id:
        raise ValidationError({'cash_session': 'Sesión no pertenece al terminal.'})
    if cash_session.status != CashSession.STATUS_OPEN:
        raise ValidationError({'cash_session': 'La caja no está abierta.'})

    # lock session row
    cash_session = CashSession.objects.select_for_update().get(id=cash_session.id)

    lines_in = data.get('lines') or []
    payments_in = data.get('payments') or []
    if not lines_in:
        raise ValidationError({'lines': 'Debe incluir al menos una línea.'})
    if not payments_in:
        raise ValidationError({'payments': 'Debe incluir al menos un pago.'})

    product_ids = [l['product'].id if hasattr(l['product'], 'id') else l['product'] for l in lines_in]
    products = {p.id: p for p in Product.objects.select_for_update().filter(company=company, id__in=product_ids)}
    if len(products) != len(set(product_ids)):
        raise ValidationError({'lines': 'Producto inválido o fuera de empresa.'})

    subtotal = Decimal('0.00')
    discount_total = Decimal('0.00')
    tax_total = Decimal('0.00')
    computed_lines = []

    for line in lines_in:
        product = products[line['product'].id if hasattr(line['product'], 'id') else line['product']]
        if not product.is_active:
            raise ValidationError({'lines': f'Producto inactivo: {product.sku}.'})
        quantity = qty(line['quantity'])
        if quantity <= 0:
            raise ValidationError({'lines': 'Cantidad inválida.'})
        unit_price = money(product.price)  # authoritative backend price
        discount = money(line.get('discount_amount') or 0)
        line_base = money(unit_price * quantity)
        if discount < 0 or discount > line_base:
            raise ValidationError({'lines': f'Descuento inválido para {product.sku}.'})
        taxed_base = money(line_base - discount)
        tax_amount = money(taxed_base * (Decimal(product.tax_rate) / Decimal('100')))
        line_total = money(taxed_base + tax_amount)
        subtotal += line_base
        discount_total += discount
        tax_total += tax_amount
        computed_lines.append({
            'product': product,
            'sku': product.sku,
            'product_name': product.name,
            'quantity': quantity,
            'unit_price': unit_price,
            'discount_amount': discount,
            'tax_rate': product.tax_rate,
            'tax_amount': tax_amount,
            'line_total': line_total,
        })

    total = money(subtotal - discount_total + tax_total)
    if total <= 0:
        raise ValidationError({'total': 'Total inválido.'})

    payment_total = Decimal('0.00')
    norm_payments = []
    for p in payments_in:
        amount = money(p['amount'])
        if amount <= 0:
            raise ValidationError({'payments': 'Monto de pago inválido.'})
        method = p['method']
        if method not in {Payment.METHOD_CASH, Payment.METHOD_CARD, Payment.METHOD_TRANSFER, Payment.METHOD_CREDIT, Payment.METHOD_OTHER}:
            raise ValidationError({'payments': 'Método de pago inválido.'})
        payment_total += amount
        norm_payments.append({'method': method, 'amount': amount, 'reference': p.get('reference', '')})

    # política MVP: solo efectivo puede sobrepagar (vuelto). No se permite pago insuficiente.
    cash_total = sum((p['amount'] for p in norm_payments if p['method'] == Payment.METHOD_CASH), Decimal('0.00'))
    non_cash_total = payment_total - cash_total
    if non_cash_total > total:
        raise ValidationError({'payments': 'Pagos no efectivo exceden el total.'})
    if payment_total < total:
        raise ValidationError({'payments': f'Pago insuficiente. Total={total} Pagado={payment_total}.'})
    if non_cash_total < total and cash_total < (total - non_cash_total):
        raise ValidationError({'payments': f'Efectivo insuficiente. Total={total} Pagado={payment_total}.'})
    change_amount = money(payment_total - total)

    customer = None
    customer_id = data.get('customer')
    if customer_id:
        customer = Customer.objects.select_for_update().filter(id=customer_id, company=company, is_active=True).first()
        if not customer:
            raise ValidationError({'customer': 'Cliente inválido.'})
    credit_total = sum((p['amount'] for p in norm_payments if p['method'] == Payment.METHOD_CREDIT), Decimal('0.00'))
    if credit_total > 0:
        if not customer:
            raise ValidationError({'customer': 'Cliente requerido para venta a crédito.'})
        # credit limit check (0 means no limit)
        if Decimal(customer.credit_limit) > 0:
            agg = CustomerLedgerEntry.objects.filter(company=company, customer=customer).aggregate(
                deb=Sum('amount', filter=__import__('django.db.models',fromlist=['Q']).Q(entry_type=CustomerLedgerEntry.TYPE_DEBIT)),
                cre=Sum('amount', filter=__import__('django.db.models',fromlist=['Q']).Q(entry_type=CustomerLedgerEntry.TYPE_CREDIT)),
            )
            balance = (agg['deb'] or Decimal('0.00')) - (agg['cre'] or Decimal('0.00'))
            if (balance + credit_total) > Decimal(customer.credit_limit):
                raise ValidationError({'customer': f'Límite de crédito excedido. Saldo={balance} Límite={customer.credit_limit}.'})

    # stock validation/policy: prevent negative for tracked inventory
    for cl in computed_lines:
        p = cl['product']
        if p.track_inventory:
            new_qty = (Decimal(p.stock_qty) - cl['quantity']).quantize(Q3)
            if new_qty < Decimal('0.000'):
                raise ValidationError({'stock': f'Stock insuficiente para {p.sku}.'})

    from django.db import IntegrityError
    try:
        with transaction.atomic():  # savepoint: permite recuperar conflicto de idempotencia sin romper tx externa
            sale = Sale.objects.create(
                company=company,
                branch=branch,
                terminal=terminal,
                cash_session=cash_session,
                created_by=user,
                customer=customer,
                sale_number=_next_sale_number(company),
                status=Sale.STATUS_CONFIRMED,
                subtotal=money(subtotal),
                discount_total=money(discount_total),
                tax_total=money(tax_total),
                total=total,
                amount_paid=money(payment_total),
                change_amount=change_amount,
                currency_code=company.currency_code,
                notes=data.get('notes', ''),
                confirmed_at=timezone.now(),
                idempotency_key=idempotency_key,
                idempotency_hash=request_hash,
            )
    except IntegrityError:
        # carrera por idempotency_key concurrente: recuperar si payload coincide
        existing = Sale.objects.filter(company=company, idempotency_key=idempotency_key).first()
        if existing:
            if existing.idempotency_hash and existing.idempotency_hash != request_hash:
                raise ValidationError({'idempotency_key': 'La clave de idempotencia ya fue usada con un payload diferente.'})
            return existing
        raise

    for cl in computed_lines:
        SaleLine.objects.create(sale=sale, **cl)
        product = cl['product']
        if product.track_inventory:
            # create movement then update projection in same tx
            InventoryMovement.objects.create(
                company=company,
                branch=branch,
                product=product,
                movement_type=InventoryMovement.TYPE_SALE,
                quantity=-cl['quantity'],
                unit_cost=product.cost,
                reference_type='SALE',
                reference_id=str(sale.id),
                note=f'Sale {sale.sale_number}',
                created_by=user,
                idempotency_key=f'sale:{sale.id}:line:{product.id}',
            )
            Product.objects.filter(id=product.id, company=company).update(stock_qty=F('stock_qty') - cl['quantity'])

    for i, p in enumerate(norm_payments):
        Payment.objects.create(
            company=company,
            sale=sale,
            method=p['method'],
            amount=p['amount'],
            reference=p['reference'],
            status=Payment.STATUS_POSTED,
            idempotency_key=f'sale:{sale.id}:payment:{i}',
        )
        if p['method'] == Payment.METHOD_CASH:
            CashMovement.objects.create(
                company=company,
                branch=branch,
                session=cash_session,
                movement_type=CashMovement.TYPE_SALE,
                amount=p['amount'],
                reason=f'Pago venta {sale.sale_number}',
                reference_type='SALE',
                reference_id=str(sale.id),
                created_by=user,
                idempotency_key=f'sale:{sale.id}:cash:{i}',
            )
            CashSession.objects.filter(id=cash_session.id).update(expected_amount=F('expected_amount') + p['amount'])
        elif p['method'] == Payment.METHOD_CREDIT:
            if not sale.customer_id:
                raise ValidationError({'customer': 'Cliente requerido para venta a crédito.'})
            CustomerLedgerEntry.objects.create(
                company=company, customer_id=sale.customer_id, entry_type=CustomerLedgerEntry.TYPE_DEBIT,
                amount=p['amount'], reference_type='SALE', reference_id=str(sale.id),
                note=f'Venta a crédito {sale.sale_number}', created_by=user,
                idempotency_key=f'sale:{sale.id}:credit:{i}',
            )

    log_action(
        actor=user,
        company=company,
        action='sale.confirmed',
        entity_type='Sale',
        entity_id=sale.id,
        after={'sale_number': sale.sale_number, 'total': str(total), 'branch': str(branch.id), 'terminal': str(terminal.id)},
    )
    enqueue_outbox(
        company=company, branch=branch, entity_type='Sale', entity_id=str(sale.id),
        event_type='sale.confirmed', idempotency_key=f'sale.confirmed:{sale.id}',
        payload={'sale_id': str(sale.id), 'sale_number': sale.sale_number, 'total': str(total), 'status': sale.status}
    )
    return sale


@transaction.atomic
def void_sale(*, user, sale: Sale, reason: str = '', idempotency_key: str = '') -> Sale:
    sale = Sale.objects.select_for_update().get(id=sale.id)
    if sale.status == Sale.STATUS_VOIDED:
        return sale
    if sale.status != Sale.STATUS_CONFIRMED:
        raise ValidationError({'status': 'Solo se pueden anular ventas confirmadas.'})
    if not reason.strip():
        raise ValidationError({'reason': 'Motivo requerido.'})

    # si hubo efectivo, la sesión debe estar abierta para registrar devolución de caja
    cash_payments = list(sale.payments.filter(status=Payment.STATUS_POSTED, method=Payment.METHOD_CASH))
    if cash_payments:
        locked_session = CashSession.objects.select_for_update().get(id=sale.cash_session_id)
        if locked_session.status != CashSession.STATUS_OPEN:
            raise ValidationError({'cash_session': 'No se puede devolver efectivo porque la sesión de caja está cerrada.'})

    # reverse inventory
    for line in sale.lines.select_related('product').all():
        if line.product.track_inventory:
            InventoryMovement.objects.create(
                company=sale.company,
                branch=sale.branch,
                product=line.product,
                movement_type=InventoryMovement.TYPE_RETURN,
                quantity=line.quantity,
                unit_cost=line.product.cost,
                reference_type='SALE_VOID',
                reference_id=str(sale.id),
                note=f'Anulación {sale.sale_number}',
                created_by=user,
                idempotency_key=f'void:{sale.id}:line:{line.product_id}',
            )
            Product.objects.filter(id=line.product_id, company=sale.company).update(stock_qty=F('stock_qty') + line.quantity)

    # refund trace per original payment (no external gateway refund)
    for i, p in enumerate(sale.payments.filter(status=Payment.STATUS_POSTED).all()):
        if p.method == Payment.METHOD_CASH:
            CashMovement.objects.create(
                company=sale.company,
                branch=sale.branch,
                session=sale.cash_session,
                movement_type=CashMovement.TYPE_REFUND,
                amount=p.amount,
                reason=f'Anulación venta {sale.sale_number}',
                reference_type='SALE_VOID',
                reference_id=str(sale.id),
                created_by=user,
                idempotency_key=f'void:{sale.id}:cash:{i}',
            )
        elif p.method == Payment.METHOD_CREDIT and sale.customer_id:
            CustomerLedgerEntry.objects.create(
                company=sale.company, customer_id=sale.customer_id, entry_type=CustomerLedgerEntry.TYPE_CREDIT,
                amount=p.amount, reference_type='SALE_VOID', reference_id=str(sale.id),
                note=f'Reverso crédito por anulación {sale.sale_number}', created_by=user,
                idempotency_key=f'void:{sale.id}:credit:{i}',
            )
        p.status = Payment.STATUS_VOIDED
        p.reference = (p.reference + f' | VOID:{sale.sale_number}').strip()
        p.save(update_fields=['status', 'reference', 'updated_at'])

    sale.status = Sale.STATUS_VOIDED
    sale.voided_at = timezone.now()
    sale.notes = (sale.notes + f'\n[VOID] {reason}').strip()
    sale.save(update_fields=['status', 'voided_at', 'notes', 'updated_at'])
    log_action(actor=user, company=sale.company, action='sale.voided', entity_type='Sale', entity_id=sale.id, after={'reason': reason, 'sale_number': sale.sale_number, 'refund_policy': 'cash_movements_only; non_cash_marked_voided_no_external_refund'})
    enqueue_outbox(company=sale.company, branch=sale.branch, entity_type='Sale', entity_id=str(sale.id),
                   event_type='sale.voided', idempotency_key=f'sale.voided:{sale.id}',
                   payload={'sale_id': str(sale.id), 'sale_number': sale.sale_number, 'status': sale.status, 'reason': reason})
    return sale


@transaction.atomic
def create_sale_return(*, user, sale: Sale, data: dict):
    from django.db import IntegrityError
    from .models import SaleReturn, SaleReturnLine
    sale = Sale.objects.select_for_update().get(id=sale.id)
    if sale.status != Sale.STATUS_CONFIRMED:
        raise ValidationError({'sale': 'Solo se pueden devolver ventas confirmadas.'})
    idempotency_key = (data.get('idempotency_key') or '').strip()
    if not idempotency_key:
        raise ValidationError({'idempotency_key': 'Requerido.'})
    reason = (data.get('reason') or '').strip()
    if not reason:
        raise ValidationError({'reason': 'Motivo requerido.'})
    refund_method = data.get('refund_method')
    if refund_method not in {Payment.METHOD_CASH, Payment.METHOD_CARD, Payment.METHOD_TRANSFER, Payment.METHOD_OTHER}:
        raise ValidationError({'refund_method': 'Método de reembolso inválido.'})

    # Lock cash session to prevent race with close
    cash_session = CashSession.objects.select_for_update().get(id=sale.cash_session_id)
    if refund_method == Payment.METHOD_CASH and cash_session.status != CashSession.STATUS_OPEN:
        raise ValidationError({'cash_session': 'Sesión cerrada: no se puede reembolsar efectivo.'})

    lines_in = data.get('lines') or []
    if not lines_in:
        raise ValidationError({'lines': 'Debe incluir líneas a devolver.'})

    request_hash = hashlib.sha256(json.dumps({
        'sale': str(sale.id), 'idempotency_key': idempotency_key,
        'reason': reason, 'refund_method': refund_method,
        'lines': [{'sale_line': str(item['sale_line']), 'quantity': str(item['quantity'])} for item in lines_in],
    }, sort_keys=True).encode()).hexdigest()
    existing = SaleReturn.objects.filter(company=sale.company, idempotency_key=idempotency_key).select_for_update().first()
    if existing:
        if existing.idempotency_hash and existing.idempotency_hash != request_hash:
            raise ValidationError({'idempotency_key': 'La clave de idempotencia ya fue usada con un payload diferente.'})
        return existing

    total_refund = Decimal('0.00')
    prepared = []
    for item in lines_in:
        sl = SaleLine.objects.select_for_update().select_related('product').filter(id=item['sale_line'], sale=sale).first()
        if not sl:
            raise ValidationError({'lines': 'Línea inválida para esta venta.'})
        q = qty(item['quantity'])
        if q <= 0:
            raise ValidationError({'lines': 'Cantidad inválida.'})
        already = SaleReturnLine.objects.filter(sale_line=sl).aggregate(t=Sum('quantity'))['t'] or Decimal('0.000')
        remaining = (Decimal(sl.quantity) - Decimal(already)).quantize(Q3)
        if q > remaining:
            raise ValidationError({'lines': f'Cantidad a devolver excede disponible para {sl.sku}. Disponible={remaining}.'})
        # proportional refund from line total
        unit_total = (Decimal(sl.line_total) / Decimal(sl.quantity))
        refund_amount = money(unit_total * q)
        total_refund = money(total_refund + refund_amount)
        prepared.append((sl, q, refund_amount))

    # Cap refund by remaining refundable amount (defensive)
    already_refunded = SaleReturn.objects.filter(sale=sale).aggregate(t=Sum('total_refund'))['t'] or Decimal('0.00')
    remaining_refundable = money(Decimal(sale.total) - Decimal(already_refunded))
    if total_refund > remaining_refundable:
        raise ValidationError({'total_refund': f'Reembolso excede monto disponible. Disponible={remaining_refundable}.'})

    if refund_method == Payment.METHOD_CASH and total_refund > 0:
        cash_paid = sale.payments.filter(status=Payment.STATUS_POSTED, method=Payment.METHOD_CASH).aggregate(t=Sum('amount'))['t'] or Decimal('0.00')
        # cash refunded by previous returns of THIS sale
        return_ids = list(SaleReturn.objects.filter(sale=sale).values_list('id', flat=True))
        cash_refunded = CashMovement.objects.filter(
            company=sale.company, session=sale.cash_session,
            movement_type=CashMovement.TYPE_REFUND,
            reference_type='SALE_RETURN', reference_id__in=[str(rid) for rid in return_ids],
        ).aggregate(t=Sum('amount'))['t'] or Decimal('0.00')
        cash_available = money(Decimal(cash_paid) - Decimal(cash_refunded))
        if total_refund > cash_available:
            raise ValidationError({'refund_method': f'Reembolso en efectivo excede efectivo disponible para devolver ({cash_available}).'})
    if refund_method == Payment.METHOD_CREDIT and total_refund > 0:
        if not sale.customer_id:
            raise ValidationError({'refund_method': 'La venta no tiene cliente para reversar crédito.'})
        credit_paid = sale.payments.filter(status=Payment.STATUS_POSTED, method=Payment.METHOD_CREDIT).aggregate(t=Sum('amount'))['t'] or Decimal('0.00')
        credit_reversed = CustomerLedgerEntry.objects.filter(company=sale.company, customer_id=sale.customer_id, entry_type=CustomerLedgerEntry.TYPE_CREDIT,
            reference_type__in=['SALE_VOID','SALE_RETURN'], reference_id__in=[str(sale.id)] + [str(x) for x in SaleReturn.objects.filter(sale=sale).values_list('id', flat=True)]).aggregate(t=Sum('amount'))['t'] or Decimal('0.00')
        credit_available = money(Decimal(credit_paid) - Decimal(credit_reversed))
        if total_refund > credit_available:
            raise ValidationError({'refund_method': f'Reembolso a crédito excede crédito disponible para reversar ({credit_available}).'})

    try:
        with transaction.atomic():  # savepoint para carrera de idempotency_key
            sr = SaleReturn.objects.create(
                company=sale.company, branch=sale.branch, sale=sale, cash_session=sale.cash_session,
                created_by=user, reason=reason, total_refund=total_refund, idempotency_key=idempotency_key,
                idempotency_hash=request_hash,
            )
    except IntegrityError:
        existing = SaleReturn.objects.filter(company=sale.company, idempotency_key=idempotency_key).first()
        if existing:
            if existing.idempotency_hash and existing.idempotency_hash != request_hash:
                raise ValidationError({'idempotency_key': 'La clave de idempotencia ya fue usada con un payload diferente.'})
            return existing
        raise
    for sl, q, refund_amount in prepared:
        SaleReturnLine.objects.create(sale_return=sr, sale_line=sl, product=sl.product, quantity=q, refund_amount=refund_amount)
        if sl.product.track_inventory:
            InventoryMovement.objects.create(
                company=sale.company, branch=sale.branch, product=sl.product,
                movement_type=InventoryMovement.TYPE_RETURN, quantity=q,
                unit_cost=sl.product.cost, reference_type='SALE_RETURN', reference_id=str(sr.id),
                note=f'Devolución {sale.sale_number}', created_by=user,
                idempotency_key=f'return:{sr.id}:line:{sl.id}',
            )
            Product.objects.filter(id=sl.product_id, company=sale.company).update(stock_qty=F('stock_qty') + q)

    if refund_method == Payment.METHOD_CASH and total_refund > 0:
        CashMovement.objects.create(
            company=sale.company, branch=sale.branch, session=sale.cash_session,
            movement_type=CashMovement.TYPE_REFUND, amount=total_refund,
            reason=f'Devolución venta {sale.sale_number}', reference_type='SALE_RETURN', reference_id=str(sr.id),
            created_by=user, idempotency_key=f'return:{sr.id}:cash',
        )
    elif refund_method == Payment.METHOD_CREDIT and total_refund > 0 and sale.customer_id:
        CustomerLedgerEntry.objects.create(
            company=sale.company, customer_id=sale.customer_id, entry_type=CustomerLedgerEntry.TYPE_CREDIT,
            amount=total_refund, reference_type='SALE_RETURN', reference_id=str(sr.id),
            note=f'Reverso crédito por devolución {sale.sale_number}', created_by=user,
            idempotency_key=f'return:{sr.id}:credit',
        )

    log_action(actor=user, company=sale.company, action='sale.returned', entity_type='SaleReturn', entity_id=sr.id,
               after={'sale': str(sale.id), 'total_refund': str(total_refund), 'refund_method': refund_method, 'reason': reason})
    enqueue_outbox(company=sale.company, branch=sale.branch, entity_type='SaleReturn', entity_id=str(sr.id),
                   event_type='sale.returned', idempotency_key=f'sale.returned:{sr.id}',
                   payload={'sale_id': str(sale.id), 'return_id': str(sr.id), 'total_refund': str(total_refund), 'refund_method': refund_method})
    return sr
