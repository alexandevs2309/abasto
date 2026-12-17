import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Product
from apps.cash.models import Terminal, CashRegister, CashSession


def env():
    company = Company.objects.create(name='A')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='owner', password='pass12345')
    cashier = User.objects.create_user(username='cashier', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    Membership.objects.create(user=cashier, company=company, role=Membership.ROLE_CASHIER)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('100.00'), expected_amount=Decimal('100.00'))
    product = Product.objects.create(company=company, sku='P1', name='P1', price=Decimal('10.00'), stock_qty=Decimal('5.000'))
    return company, branch, owner, cashier, terminal, session, product


@pytest.mark.django_db
def test_cashier_cannot_void_sale():
    company, branch, owner, cashier, terminal, session, product = env()
    client = APIClient(); client.force_authenticate(user=owner)
    res = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'perm-1',
        'lines': [{'product': str(product.id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '10.00'}],
    }, format='json')
    assert res.status_code == 201, res.data
    sale_id = res.json()['id']
    client.force_authenticate(user=cashier)
    void = client.post(f'/api/v1/sales/{sale_id}/void/', {'reason': 'x'}, format='json')
    assert void.status_code == 403
