import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Product
from apps.cash.models import Terminal, CashRegister, CashSession


def setup():
    company = Company.objects.create(name='A')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='owner', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('100.00'), expected_amount=Decimal('100.00'))
    product = Product.objects.create(company=company, sku='P1', name='P1', price=Decimal('10.00'), stock_qty=Decimal('10.000'))
    return company, branch, owner, terminal, session, product


@pytest.mark.django_db
def test_partial_return():
    company, branch, owner, terminal, session, product = setup()
    client = APIClient(); client.force_authenticate(user=owner)
    res = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'ret-sale-1',
        'lines': [{'product': str(product.id), 'quantity': '3', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '30.00'}],
    }, format='json')
    assert res.status_code == 201
    sale = res.json()
    line_id = sale['lines'][0]['id']

    ret = client.post(f"/api/v1/sales/{sale['id']}/returns/", {
        'idempotency_key': 'ret-1',
        'reason': 'Cliente devolvió 1',
        'refund_method': 'CASH',
        'lines': [{'sale_line': line_id, 'quantity': '1'}],
    }, format='json')
    assert ret.status_code == 201
    product.refresh_from_db()
    assert product.stock_qty == Decimal('8.000')  # 10-3+1

    # cannot over-return
    bad = client.post(f"/api/v1/sales/{sale['id']}/returns/", {
        'idempotency_key': 'ret-2',
        'reason': 'demasiado',
        'refund_method': 'CASH',
        'lines': [{'sale_line': line_id, 'quantity': '5'}],
    }, format='json')
    assert bad.status_code == 400
