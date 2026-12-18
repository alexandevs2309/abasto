from decimal import Decimal
import hashlib
import json
from django.db import transaction, IntegrityError
from django.db.models import Sum, F
from rest_framework.exceptions import ValidationError
from apps.catalog.models import Product
from apps.audit.services import log_action
from apps.sync.services import enqueue_outbox
from .models import InventoryMovement

Q3 = Decimal('0.001')


def q3(v):
    return Decimal(v).quantize(Q3)


def _movement_hash(*, company_id, branch_id, product_id, movement_type, quantity, note, reference_type, reference_id, idempotency_key):
    payload = {
        'company': str(company_id), 'branch': str(branch_id), 'product': str(product_id),
        'movement_type': movement_type, 'quantity': str(quantity), 'note': note or '',
        'reference_type': reference_type or '', 'reference_id': reference_id or '',
        'idempotency_key': idempotency_key,
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()


def reconcile_product_stock(*, company, product, actor=None, fix=False):
    expected = InventoryMovement.objects.filter(company=company, product=product).aggregate(t=Sum('quantity'))['t'] or Decimal('0.000')
    current = Decimal(product.stock_qty)
    diff = current - expected
    result = {
        'product_id': str(product.id),
        'sku': product.sku,
        'current': str(current),
        'expected_from_movements': str(expected),
        'difference': str(diff),
        'fixed': False,
    }
    if fix and diff != 0:
        with transaction.atomic():
            # Controlled projection rebuild (no artificial movement). Audited.
            Product.objects.filter(id=product.id, company=company).update(stock_qty=expected)
            log_action(actor=actor, company=company, action='inventory.reconciled', entity_type='Product', entity_id=product.id,
                       before={'stock_qty': str(current)}, after={'stock_qty': str(expected), 'difference': str(diff), 'source': 'movements_sum'})
        result['fixed'] = True
        result['new_stock_qty'] = str(expected)
    return result


def reconcile_company_inventory(*, company, actor=None, fix=False):
    results = []
    for product in Product.objects.filter(company=company).order_by('sku'):
        results.append(reconcile_product_stock(company=company, product=product, actor=actor, fix=fix))
    return results


@transaction.atomic
def create_manual_movement(*, user, company, branch, product, movement_type, quantity, note='', reference_type='MANUAL', reference_id='', idempotency_key=''):
    idempotency_key = (idempotency_key or '').strip()
    if not idempotency_key:
        raise ValidationError({'idempotency_key': 'Requerido.'})
    if movement_type not in {InventoryMovement.TYPE_IN, InventoryMovement.TYPE_OUT, InventoryMovement.TYPE_ADJUSTMENT}:
        raise ValidationError({'movement_type': 'Tipo no permitido para movimiento manual.'})
    if branch.company_id != company.id:
        raise ValidationError({'branch': 'Sucursal no pertenece a la empresa.'})
    if product.company_id != company.id:
        raise ValidationError({'product': 'Producto no pertenece a la empresa.'})
    if not product.is_active:
        raise ValidationError({'product': 'Producto inactivo.'})
    if not product.track_inventory:
        raise ValidationError({'product': 'El producto no controla inventario.'})

    qty = q3(quantity)
    if movement_type == InventoryMovement.TYPE_IN:
        if qty <= 0:
            raise ValidationError({'quantity': 'La cantidad de entrada debe ser mayor que cero.'})
        delta = qty
    elif movement_type == InventoryMovement.TYPE_OUT:
        if qty <= 0:
            raise ValidationError({'quantity': 'La cantidad de salida debe ser mayor que cero.'})
        delta = -qty
    else:  # ADJUSTMENT
        if qty == 0:
            raise ValidationError({'quantity': 'El ajuste no puede ser cero.'})
        if not (note or '').strip():
            raise ValidationError({'note': 'Motivo requerido para ajuste.'})
        delta = qty  # signed: positive adds, negative subtracts

    request_hash = _movement_hash(
        company_id=company.id, branch_id=branch.id, product_id=product.id,
        movement_type=movement_type, quantity=delta, note=note,
        reference_type=reference_type, reference_id=reference_id, idempotency_key=idempotency_key,
    )

    # Idempotency (locked)
    existing = InventoryMovement.objects.filter(company=company, idempotency_key=idempotency_key).select_for_update().first()
    if existing:
        existing_hash = _movement_hash(
            company_id=existing.company_id, branch_id=existing.branch_id, product_id=existing.product_id,
            movement_type=existing.movement_type, quantity=Decimal(existing.quantity), note=existing.note,
            reference_type=existing.reference_type, reference_id=existing.reference_id, idempotency_key=existing.idempotency_key,
        )
        if existing_hash != request_hash:
            raise ValidationError({'idempotency_key': 'La clave de idempotencia ya fue usada con un payload diferente.'})
        product_locked = Product.objects.select_for_update().get(id=existing.product_id)
        return existing, product_locked

    # Lock product row for stock integrity
    product_locked = Product.objects.select_for_update().get(id=product.id, company=company)
    new_stock = (Decimal(product_locked.stock_qty) + delta).quantize(Q3)
    if new_stock < Decimal('0.000'):
        raise ValidationError({'stock': f'Stock insuficiente. Actual={product_locked.stock_qty} delta={delta}.'})

    try:
        with transaction.atomic():  # savepoint for concurrent idempotency insert
            movement = InventoryMovement.objects.create(
                company=company,
                branch=branch,
                product=product_locked,
                movement_type=movement_type,
                quantity=delta,
                unit_cost=product_locked.cost,
                reference_type=(reference_type or 'MANUAL').strip()[:64],
                reference_id=(reference_id or '').strip()[:64],
                note=(note or '').strip()[:255],
                created_by=user,
                idempotency_key=idempotency_key,
            )
    except IntegrityError:
        existing = InventoryMovement.objects.filter(company=company, idempotency_key=idempotency_key).first()
        if existing:
            existing_hash = _movement_hash(
                company_id=existing.company_id, branch_id=existing.branch_id, product_id=existing.product_id,
                movement_type=existing.movement_type, quantity=Decimal(existing.quantity), note=existing.note,
                reference_type=existing.reference_type, reference_id=existing.reference_id, idempotency_key=existing.idempotency_key,
            )
            if existing_hash != request_hash:
                raise ValidationError({'idempotency_key': 'La clave de idempotencia ya fue usada con un payload diferente.'})
            product_locked = Product.objects.select_for_update().get(id=existing.product_id)
            return existing, product_locked
        raise

    Product.objects.filter(id=product_locked.id, company=company).update(stock_qty=F('stock_qty') + delta)
    product_locked.refresh_from_db()
    log_action(
        actor=user,
        company=company,
        action='inventory.movement.manual',
        entity_type='InventoryMovement',
        entity_id=movement.id,
        after={
            'movement_type': movement_type,
            'quantity': str(delta),
            'product': str(product_locked.id),
            'branch': str(branch.id),
            'resulting_stock': str(product_locked.stock_qty),
            'idempotency_key': idempotency_key,
            'reference_type': movement.reference_type,
            'reference_id': movement.reference_id,
        },
    )
    enqueue_outbox(company=company, branch=branch, entity_type='InventoryMovement', entity_id=str(movement.id),
                   event_type='inventory.movement.created', idempotency_key=f'inventory.movement:{movement.id}',
                   payload={'movement_id': str(movement.id), 'product_id': str(product_locked.id), 'type': movement_type, 'quantity': str(delta), 'resulting_stock': str(product_locked.stock_qty)})
    return movement, product_locked
