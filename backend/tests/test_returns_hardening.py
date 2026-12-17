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


def confirm(client, company, branch, terminal, session, product, key, qty='2', cash='20.00'):
    res = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': key,
        'lines': [{'product': str(product.id), 'quantity': qty, 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': cash}],
    }, format='json')
    assert res.status_code == 201, res.data
    return res.json()


@pytest.mark.django_db
def test_return_idempotency_same_payload_returns_existing():
    company, branch, owner, terminal, session, product = setup()
    client = APIClient(); client.force_authenticate(user=owner)
    sale = confirm(client, company, branch, terminal, session, product, 's1')
    line_id = sale['lines'][0]['id']
    payload = {'idempotency_key': 'r1', 'reason': 'x', 'refund_method': 'CASH', 'lines': [{'sale_line': line_id, 'quantity': '1'}]}
    r1 = client.post(f"/api/v1/sales/{sale['id']}/returns/", payload, format='json')
    r2 = client.post(f"/api/v1/sales/{sale['id']}/returns/", payload, format='json')
    assert r1.status_code == 201
    assert r2.status_code == 201
    assert r1.json()['id'] == r2.json()['id']


@pytest.mark.django_db
def test_return_idempotency_conflicting_payload_rejected():
    company, branch, owner, terminal, session, product = setup()
    client = APIClient(); client.force_authenticate(user=owner)
    sale = confirm(client, company, branch, terminal, session, product, 's1', qty='3', cash='30.00')
    line_id = sale['lines'][0]['id']
    r1 = client.post(f"/api/v1/sales/{sale['id']}/returns/", {'idempotency_key': 'r1', 'reason': 'x', 'refund_method': 'CASH', 'lines': [{'sale_line': line_id, 'quantity': '1'}]}, format='json')
    r2 = client.post(f"/api/v1/sales/{sale['id']}/returns/", {'idempotency_key': 'r1', 'reason': 'x', 'refund_method': 'CASH', 'lines': [{'sale_line': line_id, 'quantity': '2'}]}, format='json')
    assert r1.status_code == 201
    assert r2.status_code == 400


@pytest.mark.django_db
def test_return_cash_cannot_exceed_cash_paid_on_mixed_sale():
    company, branch, owner, terminal, session, product = setup()
    client = APIClient(); client.force_authenticate(user=owner)
    # sale total 20, paid 10 cash + 10 card
    res = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'mix1',
        'lines': [{'product': str(product.id), 'quantity': '2', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '10.00'}, {'method': 'CARD', 'amount': '10.00'}],
    }, format='json')
    assert res.status_code == 201
    sale = res.json(); line_id = sale['lines'][0]['id']
    # try refund 20 as cash -> should fail (only 10 cash paid)
    bad = client.post(f"/api/v1/sales/{sale['id']}/returns/", {
        'idempotency_key': 'r-cash-too-much', 'reason': 'x', 'refund_method': 'CASH',
        'lines': [{'sale_line': line_id, 'quantity': '2'}],
    }, format='json')
    assert bad.status_code == 400


@pytest.mark.django_db
def test_return_on_voided_sale_rejected():
    company, branch, owner, terminal, session, product = setup()
    client = APIClient(); client.force_authenticate(user=owner)
    sale = confirm(client, company, branch, terminal, session, product, 's1')
    void = client.post(f"/api/v1/sales/{sale['id']}/void/", {'reason': 'x'}, format='json')
    assert void.status_code == 200
    line_id = sale['lines'][0]['id']
    ret = client.post(f"/api/v1/sales/{sale['id']}/returns/", {'idempotency_key': 'r1', 'reason': 'x', 'refund_method': 'CASH', 'lines': [{'sale_line': line_id, 'quantity': '1'}]}, format='json')
    assert ret.status_code == 400

from apps.cash.models import CashMovement


@pytest.mark.django_db
def test_non_cash_refund_does_not_create_cash_movement():
    company, branch, owner, terminal, session, product = setup()
    client = APIClient(); client.force_authenticate(user=owner)
    # sale paid by card
    res = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'card-sale',
        'lines': [{'product': str(product.id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CARD', 'amount': '10.00'}],
    }, format='json')
    assert res.status_code == 201
    sale = res.json(); line_id = sale['lines'][0]['id']
    before = CashMovement.objects.filter(session=session, movement_type='REFUND').count()
    ret = client.post(f"/api/v1/sales/{sale['id']}/returns/", {
        'idempotency_key': 'r-card', 'reason': 'cliente devolvio', 'refund_method': 'CARD',
        'lines': [{'sale_line': line_id, 'quantity': '1'}],
    }, format='json')
    assert ret.status_code == 201
    after = CashMovement.objects.filter(session=session, movement_type='REFUND').count()
    assert after == before  # no cash movement for card refund
