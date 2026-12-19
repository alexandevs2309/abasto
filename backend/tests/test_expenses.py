import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model

from apps.tenancy.models import Company, Branch
from apps.identity.models import Membership
from apps.cash.models import CashRegister, CashSession, Terminal, CashMovement

User = get_user_model()


def setup_data():
    owner = User.objects.create_user(username='expowner', password='x')
    company = Company.objects.create(name='ExpCo')
    branch = Branch.objects.create(company=company, name='Main', code='M')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER, is_active=True)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, status=CashSession.STATUS_OPEN, opening_amount=Decimal('1000.00'), expected_amount=Decimal('1000.00'))
    return owner, company, branch, session


@pytest.mark.django_db
def test_create_expense_posts_cash_out_and_void_reverses():
    owner, company, branch, session = setup_data()
    api = APIClient(); api.force_authenticate(user=owner)

    r = api.post('/api/v1/expenses/', {
        'company': str(company.id), 'branch': str(branch.id),
        'description': 'Compra bolsas', 'amount': '120.00',
        'payment_method': 'CASH', 'cash_session': str(session.id),
        'idempotency_key': 'exp-1'
    }, format='json')
    assert r.status_code == 201
    exp_id = r.data['id']
    assert r.data['status'] == 'POSTED'
    assert CashMovement.objects.filter(company=company, reference_type='EXPENSE', reference_id=exp_id, movement_type=CashMovement.TYPE_OUT).count() == 1

    # idempotent
    r2 = api.post('/api/v1/expenses/', {
        'company': str(company.id), 'branch': str(branch.id),
        'description': 'Compra bolsas', 'amount': '120.00',
        'payment_method': 'CASH', 'cash_session': str(session.id),
        'idempotency_key': 'exp-1'
    }, format='json')
    assert r2.status_code == 200
    assert CashMovement.objects.filter(company=company, reference_type='EXPENSE', reference_id=exp_id).count() == 1

    # void
    rv = api.post(f'/api/v1/expenses/{exp_id}/void/')
    assert rv.status_code == 200
    assert rv.data['status'] == 'VOIDED'
    assert CashMovement.objects.filter(company=company, reference_type='EXPENSE_VOID', reference_id=exp_id, movement_type=CashMovement.TYPE_IN).count() == 1

    # void idempotent
    rv2 = api.post(f'/api/v1/expenses/{exp_id}/void/')
    assert rv2.status_code == 200
    assert CashMovement.objects.filter(company=company, reference_type='EXPENSE_VOID', reference_id=exp_id).count() == 1
