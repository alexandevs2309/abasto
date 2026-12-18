from decimal import Decimal
import hashlib, json
from django.db import transaction
from django.db.models import F
from rest_framework.exceptions import ValidationError
from apps.audit.services import log_action
from apps.sync.services import enqueue_outbox
from .models import CashSession, CashMovement

Q2 = Decimal('0.01')

def money(v):
    return Decimal(v).quantize(Q2)


def _hash(company_id, session_id, movement_type, amount, reason, reference_type, reference_id, idempotency_key):
    payload = {
        'company': str(company_id), 'session': str(session_id), 'movement_type': movement_type,
        'amount': str(amount), 'reason': reason or '', 'reference_type': reference_type or '',
        'reference_id': reference_id or '', 'idempotency_key': idempotency_key,
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()


@transaction.atomic
def create_manual_cash_movement(*, user, session, movement_type, amount, reason='', reference_type='MANUAL', reference_id='', idempotency_key=''):
    idempotency_key = (idempotency_key or '').strip()
    if not idempotency_key:
        raise ValidationError({'idempotency_key': 'Requerido.'})
    if movement_type not in {CashMovement.TYPE_IN, CashMovement.TYPE_OUT}:
        raise ValidationError({'movement_type': 'Solo se permite IN/OUT manual.'})
    amount = money(amount)
    if amount <= 0:
        raise ValidationError({'amount': 'Monto debe ser mayor que cero.'})
    reason = (reason or '').strip()
    if not reason:
        raise ValidationError({'reason': 'Motivo requerido.'})

    session = CashSession.objects.select_for_update().get(id=session.id)
    if session.status != CashSession.STATUS_OPEN:
        raise ValidationError({'session': 'La sesión de caja no está abierta.'})

    req_hash = _hash(session.company_id, session.id, movement_type, amount, reason, reference_type, reference_id, idempotency_key)
    existing = CashMovement.objects.filter(company_id=session.company_id, idempotency_key=idempotency_key).select_for_update().first()
    if existing:
        if existing.session_id != session.id or existing.movement_type != movement_type or money(existing.amount) != amount or (existing.reason or '') != reason:
            raise ValidationError({'idempotency_key': 'La clave de idempotencia ya fue usada con un payload diferente.'})
        return existing

    movement = CashMovement.objects.create(
        company_id=session.company_id,
        branch_id=session.branch_id,
        session=session,
        movement_type=movement_type,
        amount=amount,
        reason=reason,
        reference_type=(reference_type or 'MANUAL')[:64],
        reference_id=(reference_id or '')[:64],
        created_by=user,
        idempotency_key=idempotency_key,
    )
    # update expected amount projection
    delta = amount if movement_type == CashMovement.TYPE_IN else -amount
    CashSession.objects.filter(id=session.id).update(expected_amount=F('expected_amount') + delta)
    log_action(actor=user, company=session.company, action='cash.movement.manual', entity_type='CashMovement', entity_id=movement.id,
               after={'movement_type': movement_type, 'amount': str(amount), 'session': str(session.id), 'reason': reason, 'idempotency_key': idempotency_key})
    enqueue_outbox(company=session.company, branch=session.branch, entity_type='CashMovement', entity_id=str(movement.id),
                   event_type='cash.movement.created', idempotency_key=f'cash.movement:{movement.id}',
                   payload={'movement_id': str(movement.id), 'session_id': str(session.id), 'type': movement_type, 'amount': str(amount)})
    return movement
