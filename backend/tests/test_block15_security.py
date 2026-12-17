import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.cash.models import Terminal, CashRegister, CashSession


@pytest.mark.django_db
def test_user_cannot_close_other_company_session():
    c1 = Company.objects.create(name='A')
    c2 = Company.objects.create(name='B')
    b1 = Branch.objects.create(company=c1, code='S1', name='S1')
    b2 = Branch.objects.create(company=c2, code='S1', name='S1')
    owner1 = User.objects.create_user(username='o1', password='pass12345')
    owner2 = User.objects.create_user(username='o2', password='pass12345')
    Membership.objects.create(user=owner1, company=c1, role=Membership.ROLE_OWNER)
    Membership.objects.create(user=owner2, company=c2, role=Membership.ROLE_OWNER)
    t2 = Terminal.objects.create(company=c2, branch=b2, code='T1', name='T1')
    r2 = CashRegister.objects.create(company=c2, branch=b2, terminal=t2, name='Caja 1')
    s2 = CashSession.objects.create(company=c2, branch=b2, cash_register=r2, opened_by=owner2, opening_amount=Decimal('10.00'), expected_amount=Decimal('10.00'))

    client = APIClient(); client.force_authenticate(user=owner1)
    res = client.post(f'/api/v1/cash-sessions/{s2.id}/close/', {'counted_amount': '10.00'}, format='json')
    assert res.status_code == 404
    s2.refresh_from_db()
    assert s2.status == 'OPEN'


@pytest.mark.django_db
def test_user_cannot_open_session_on_other_company_register():
    c1 = Company.objects.create(name='A')
    c2 = Company.objects.create(name='B')
    b2 = Branch.objects.create(company=c2, code='S1', name='S1')
    owner1 = User.objects.create_user(username='o1', password='pass12345')
    owner2 = User.objects.create_user(username='o2', password='pass12345')
    Membership.objects.create(user=owner1, company=c1, role=Membership.ROLE_OWNER)
    Membership.objects.create(user=owner2, company=c2, role=Membership.ROLE_OWNER)
    t2 = Terminal.objects.create(company=c2, branch=b2, code='T1', name='T1')
    r2 = CashRegister.objects.create(company=c2, branch=b2, terminal=t2, name='Caja 1')

    client = APIClient(); client.force_authenticate(user=owner1)
    res = client.post('/api/v1/cash-sessions/open/', {'cash_register': str(r2.id), 'opening_amount': '10.00'}, format='json')
    assert res.status_code in (400, 403, 404)
    assert CashSession.objects.filter(cash_register=r2).count() == 0

from apps.catalog.models import Product


@pytest.mark.django_db
def test_user_cannot_confirm_sale_on_other_company_cash_session():
    c1 = Company.objects.create(name='A')
    c2 = Company.objects.create(name='B')
    b1 = Branch.objects.create(company=c1, code='S1', name='S1')
    b2 = Branch.objects.create(company=c2, code='S1', name='S1')
    owner1 = User.objects.create_user(username='o1b', password='pass12345')
    owner2 = User.objects.create_user(username='o2b', password='pass12345')
    Membership.objects.create(user=owner1, company=c1, role=Membership.ROLE_OWNER)
    Membership.objects.create(user=owner2, company=c2, role=Membership.ROLE_OWNER)
    t2 = Terminal.objects.create(company=c2, branch=b2, code='T1', name='T1')
    r2 = CashRegister.objects.create(company=c2, branch=b2, terminal=t2, name='Caja 1')
    s2 = CashSession.objects.create(company=c2, branch=b2, cash_register=r2, opened_by=owner2, opening_amount=Decimal('10.00'), expected_amount=Decimal('10.00'))
    p1 = Product.objects.create(company=c1, sku='P1', name='P1', price=Decimal('10.00'), stock_qty=Decimal('5.000'))

    client = APIClient(); client.force_authenticate(user=owner1)
    res = client.post('/api/v1/sales/confirm/', {
        'company': str(c1.id), 'branch': str(b1.id), 'terminal': str(t2.id),
        'cash_session': str(s2.id), 'idempotency_key': 'x1',
        'lines': [{'product': str(p1.id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '10.00'}],
    }, format='json')
    assert res.status_code == 400


@pytest.mark.django_db
def test_cashier_cannot_delete_product_or_terminal():
    company = Company.objects.create(name='A')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='ownerx', password='pass12345')
    cashier = User.objects.create_user(username='cashierx', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    Membership.objects.create(user=cashier, company=company, role=Membership.ROLE_CASHIER)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    product = Product.objects.create(company=company, sku='P1', name='P1', price=Decimal('10.00'), stock_qty=Decimal('1.000'))

    client = APIClient(); client.force_authenticate(user=cashier)
    r1 = client.delete(f'/api/v1/products/{product.id}/')
    r2 = client.delete(f'/api/v1/terminals/{terminal.id}/')
    assert r1.status_code == 403
    assert r2.status_code == 403


@pytest.mark.django_db
def test_generic_cash_session_create_blocked():
    company = Company.objects.create(name='A')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='ownery', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    client = APIClient(); client.force_authenticate(user=owner)
    res = client.post('/api/v1/cash-sessions/', {'cash_register': str(register.id), 'opening_amount': '10.00'}, format='json')
    assert res.status_code == 403
