from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import log_action
from apps.cash.models import CashMovement, CashSession
from apps.sync.services import enqueue_outbox
from .models import Expense, ExpenseCategory


def q2(v):
    return Decimal(v).quantize(Decimal('0.01'))


@transaction.atomic
def create_expense(*, user, company, branch, description, amount, idempotency_key, category=None, supplier=None, expense_date=None, payment_method=Expense.METHOD_CASH, cash_session=None, reference='', notes='', post_now=True):
    if not idempotency_key or not str(idempotency_key).strip():
        raise ValidationError({'idempotency_key': 'Requerido.'})
    idempotency_key = str(idempotency_key).strip()
    amount = q2(amount)
    if amount <= 0:
        raise ValidationError({'amount': 'Monto debe ser mayor que cero.'})
    existing = Expense.objects.filter(company=company, idempotency_key=idempotency_key).select_for_update().first()
    if existing:
        return existing, False
    if branch.company_id != company.id:
        raise ValidationError({'branch': 'Sucursal no pertenece a la empresa.'})
    if category and category.company_id != company.id:
        raise ValidationError({'category': 'Categoría no pertenece a la empresa.'})
    if supplier and supplier.company_id != company.id:
        raise ValidationError({'supplier': 'Proveedor no pertenece a la empresa.'})

    cs = None
    if payment_method == Expense.METHOD_CASH:
        if not cash_session:
            raise ValidationError({'cash_session': 'Requerida para gasto en efectivo.'})
        cs = CashSession.objects.select_for_update().get(id=cash_session.id, company=company)
        if cs.status != CashSession.STATUS_OPEN:
            raise ValidationError({'cash_session': 'La sesión de caja no está abierta.'})
        if cs.branch_id != branch.id:
            raise ValidationError({'cash_session': 'La sesión no pertenece a la sucursal.'})

    expense = Expense.objects.create(
        company=company, branch=branch, category=category, supplier=supplier,
        description=(description or '').strip(), amount=amount, expense_date=expense_date,
        status=Expense.STATUS_DRAFT, payment_method=payment_method, cash_session=cs,
        reference=(reference or '')[:64], notes=(notes or '').strip(),
        created_by=user, idempotency_key=idempotency_key,
    )
    if not expense.description:
        raise ValidationError({'description': 'Descripción requerida.'})

    if post_now:
        _post_expense(expense=expense, user=user)

    log_action(actor=user, company=company, action='expense.created', entity_type='Expense', entity_id=expense.id, after={'amount': str(expense.amount), 'status': expense.status, 'method': expense.payment_method})
    enqueue_outbox(company=company, branch=branch, entity_type='Expense', entity_id=str(expense.id), event_type='expense.created', idempotency_key=f'expense.created:{expense.id}', payload={'expense_id': str(expense.id), 'status': expense.status, 'amount': str(expense.amount)})
    return expense, True


def _post_expense(*, expense: Expense, user):
    if expense.status == Expense.STATUS_POSTED:
        return expense
    if expense.status == Expense.STATUS_VOIDED:
        raise ValidationError({'status': 'No se puede publicar un gasto anulado.'})
    if expense.payment_method == Expense.METHOD_CASH:
        if not expense.cash_session_id:
            raise ValidationError({'cash_session': 'Requerida para gasto en efectivo.'})
        session = CashSession.objects.select_for_update().get(id=expense.cash_session_id)
        if session.status != CashSession.STATUS_OPEN:
            raise ValidationError({'cash_session': 'La sesión de caja no está abierta.'})
        CashMovement.objects.get_or_create(
            company=expense.company,
            idempotency_key=f'cash:expense:{expense.id}',
            defaults={
                'branch': expense.branch,
                'session': session,
                'movement_type': CashMovement.TYPE_OUT,
                'amount': expense.amount,
                'reason': f'Gasto: {expense.description}'[:255],
                'reference_type': 'EXPENSE',
                'reference_id': str(expense.id),
                'created_by': user,
            }
        )
    expense.status = Expense.STATUS_POSTED
    expense.posted_at = timezone.now()
    expense.save(update_fields=['status', 'posted_at', 'updated_at'])
    return expense


@transaction.atomic
def void_expense(*, expense: Expense, user):
    expense = Expense.objects.select_for_update().get(id=expense.id)
    if expense.status == Expense.STATUS_VOIDED:
        return expense, False
    if expense.status != Expense.STATUS_POSTED:
        raise ValidationError({'status': 'Solo se puede anular un gasto publicado.'})
    # reversal movement for cash
    if expense.payment_method == Expense.METHOD_CASH and expense.cash_session_id:
        session = CashSession.objects.select_for_update().get(id=expense.cash_session_id)
        if session.status != CashSession.STATUS_OPEN:
            raise ValidationError({'cash_session': 'No se puede anular: la sesión de caja está cerrada. Registre ajuste manual.'})
        CashMovement.objects.get_or_create(
            company=expense.company,
            idempotency_key=f'cash:expense:void:{expense.id}',
            defaults={
                'branch': expense.branch,
                'session': session,
                'movement_type': CashMovement.TYPE_IN,
                'amount': expense.amount,
                'reason': f'Reverso gasto: {expense.description}'[:255],
                'reference_type': 'EXPENSE_VOID',
                'reference_id': str(expense.id),
                'created_by': user,
            }
        )
    expense.status = Expense.STATUS_VOIDED
    expense.voided_at = timezone.now()
    expense.save(update_fields=['status', 'voided_at', 'updated_at'])
    log_action(actor=user, company=expense.company, action='expense.voided', entity_type='Expense', entity_id=expense.id, after={'status': expense.status})
    enqueue_outbox(company=expense.company, branch=expense.branch, entity_type='Expense', entity_id=str(expense.id), event_type='expense.voided', idempotency_key=f'expense.voided:{expense.id}', payload={'expense_id': str(expense.id), 'status': expense.status})
    return expense, True
