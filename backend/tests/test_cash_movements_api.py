import pytest
from decimal import Decimal
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Product
from apps.cash.models import Terminal, CashRegister, CashSession, CashMovement


def setup_env():
    company = Company.objects.create(name='CashCo')
    branch = Branch.objects.create(company=company, code='S1', name='Sucursal 1')
    owner = User.objects.create_user(username='owner_cashmv', password='pass12345')
    cashier = User.objects.create_user(username='cashier_cashmv', password='pass12345')
    Membership.objects.create(user=owner, company=company, branch=branch, role=Membership.ROLE_OWNER)
    Membership.objects.create(user=cashier, company=company, branch=branch, role=Membership.ROLE_CASHIER)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('100.00'), expected_amount=Decimal('100.00'))
    m1 = CashMovement.objects.create(company=company, branch=branch, session=session, movement_type=CashMovement.TYPE_SALE, amount=Decimal('50.00'), reference_type='SALE', reference_id='x', created_by=owner)
    m2 = CashMovement.objects.create(company=company, branch=branch, session=session, movement_type=CashMovement.TYPE_REFUND, amount=Decimal('10.00'), reference_type='SALE_VOID', reference_id='y', created_by=owner)
    other = Company.objects.create(name='Other')
    other_branch = Branch.objects.create(company=other, code='O1', name='O1')
    other_owner = User.objects.create_user(username='other_cashmv', password='pass12345')
    Membership.objects.create(user=other_owner, company=other, role=Membership.ROLE_OWNER)
    return company, branch, owner, cashier, session, m1, m2, other, other_owner


@pytest.mark.django_db
def test_cash_movements_list_scoped_and_filters():
    company, branch, owner, cashier, session, m1, m2, other, other_owner = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    res = client.get('/api/v1/cash-movements/')
    assert res.status_code == 200
    data = res.json()['results']
    assert len(data) == 2
    # filter by type
    res2 = client.get('/api/v1/cash-movements/?movement_type=SALE')
    assert res2.status_code == 200
    assert len(res2.json()['results']) == 1
    assert res2.json()['results'][0]['id'] == str(m1.id)


@pytest.mark.django_db
def test_cash_movements_cross_company_denied():
    company, branch, owner, cashier, session, m1, m2, other, other_owner = setup_env()
    client = APIClient(); client.force_authenticate(user=other_owner)
    res = client.get('/api/v1/cash-movements/')
    assert res.status_code == 200
    assert len(res.json()['results']) == 0
    # detail
    res2 = client.get(f'/api/v1/cash-movements/{m1.id}/')
    assert res2.status_code == 404


@pytest.mark.django_db
def test_cash_movements_manual_create_and_immutable_update_delete():
    company, branch, owner, cashier, session, m1, m2, other, other_owner = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    res = client.post('/api/v1/cash-movements/', {
        'session': str(session.id), 'movement_type': 'IN', 'amount': '25.00', 'reason': 'Ingreso manual', 'idempotency_key': 'cash-m-1'
    }, format='json')
    assert res.status_code == 201
    data = res.json()
    assert data['movement_type'] == 'IN'
    # immutable
    res2 = client.patch(f"/api/v1/cash-movements/{data['id']}/", {'reason': 'x'}, format='json')
    assert res2.status_code in (403, 405)
    res3 = client.delete(f"/api/v1/cash-movements/{data['id']}/")
    assert res3.status_code in (403, 405)
