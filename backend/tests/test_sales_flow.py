import pytest
from decimal import Decimal
from django.db import transaction
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Product
from apps.cash.models import Terminal, CashRegister, CashSession
from apps.sales.models import Sale, Payment
from apps.inventory.models import InventoryMovement


def setup_sale_env():
    company = Company.objects.create(name='Colmado Demo')
    branch = Branch.objects.create(company=company, code='S1', name='Sucursal 1')
    owner = User.objects.create_user(username='owner', password='pass12345')
    Membership.objects.create(user=owner, company=company, branch=branch, role=Membership.ROLE_OWNER)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='Terminal 1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('1000.00'), expected_amount=Decimal('1000.00'))
    p1 = Product.objects.create(company=company, sku='P1', barcode='111', name='Coca Cola', price=Decimal('50.00'), cost=Decimal('30.00'), stock_qty=Decimal('10.000'))
    p2 = Product.objects.create(company=company, sku='P2', barcode='222', name='Platanitos', price=Decimal('25.00'), cost=Decimal('10.00'), stock_qty=Decimal('5.000'))
    return company, branch, owner, terminal, register, session, p1, p2


@pytest.mark.django_db
def test_full_sale_flow_cash():
    company, branch, owner, terminal, register, session, p1, p2 = setup_sale_env()
    client = APIClient()
    client.force_authenticate(user=owner)

    payload = {
        'company': str(company.id),
        'branch': str(branch.id),
        'terminal': str(terminal.id),
        'cash_session': str(session.id),
        'idempotency_key': 'sale-001',
        'lines': [
            {'product': str(p1.id), 'quantity': '2', 'discount_amount': '0.00'},
            {'product': str(p2.id), 'quantity': '1', 'discount_amount': '0.00'},
        ],
        'payments': [{'method': 'CASH', 'amount': '125.00', 'reference': ''}],
    }
    res = client.post('/api/v1/sales/confirm/', payload, format='json')
    assert res.status_code == 201
    data = res.json()
    assert data['status'] == 'CONFIRMED'
    assert data['total'] == '125.00'
    assert data['sale_number'].startswith('S-')

    p1.refresh_from_db(); p2.refresh_from_db()
    assert p1.stock_qty == Decimal('8.000')
    assert p2.stock_qty == Decimal('4.000')
    assert InventoryMovement.objects.filter(reference_type='SALE', reference_id=data['id']).count() == 2
    assert Payment.objects.filter(sale_id=data['id']).count() == 1
    assert Sale.objects.count() == 1


@pytest.mark.django_db
def test_idempotent_sale_confirm_does_not_duplicate():
    company, branch, owner, terminal, register, session, p1, _ = setup_sale_env()
    client = APIClient()
    client.force_authenticate(user=owner)
    payload = {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'same-key',
        'lines': [{'product': str(p1.id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '50.00'}],
    }
    r1 = client.post('/api/v1/sales/confirm/', payload, format='json')
    r2 = client.post('/api/v1/sales/confirm/', payload, format='json')
    assert r1.status_code == 201
    assert r2.status_code == 201
    assert r1.json()['id'] == r2.json()['id']
    p1.refresh_from_db()
    assert p1.stock_qty == Decimal('9.000')
    assert Sale.objects.count() == 1
    assert InventoryMovement.objects.filter(reference_type='SALE').count() == 1


@pytest.mark.django_db
def test_cannot_sell_without_open_cash_session():
    company, branch, owner, terminal, register, session, p1, _ = setup_sale_env()
    session.status = CashSession.STATUS_CLOSED
    session.save(update_fields=['status'])
    client = APIClient()
    client.force_authenticate(user=owner)
    payload = {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'closed-1',
        'lines': [{'product': str(p1.id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '50.00'}],
    }
    res = client.post('/api/v1/sales/confirm/', payload, format='json')
    assert res.status_code == 400
    assert Sale.objects.count() == 0
    p1.refresh_from_db()
    assert p1.stock_qty == Decimal('10.000')


@pytest.mark.django_db
def test_insufficient_payment_rejected():
    company, branch, owner, terminal, register, session, p1, _ = setup_sale_env()
    client = APIClient(); client.force_authenticate(user=owner)
    payload = {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'insuf-1',
        'lines': [{'product': str(p1.id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '20.00'}],
    }
    res = client.post('/api/v1/sales/confirm/', payload, format='json')
    assert res.status_code == 400
    assert Sale.objects.count() == 0


@pytest.mark.django_db
def test_cross_company_cannot_confirm_or_read_sale():
    company, branch, owner, terminal, register, session, p1, _ = setup_sale_env()
    other = Company.objects.create(name='Other')
    other_user = User.objects.create_user(username='other', password='pass12345')
    Membership.objects.create(user=other_user, company=other, role=Membership.ROLE_OWNER)

    client = APIClient(); client.force_authenticate(user=owner)
    ok = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'cross-1',
        'lines': [{'product': str(p1.id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '50.00'}],
    }, format='json')
    assert ok.status_code == 201
    sale_id = ok.json()['id']

    client.force_authenticate(user=other_user)
    res = client.get(f'/api/v1/sales/{sale_id}/')
    assert res.status_code == 404

    # cannot confirm sale in other company
    res2 = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'cross-2',
        'lines': [{'product': str(p1.id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '50.00'}],
    }, format='json')
    assert res2.status_code in (400, 403)


@pytest.mark.django_db
def test_mixed_payment_and_stock_insufficient():
    company, branch, owner, terminal, register, session, p1, _ = setup_sale_env()
    client = APIClient(); client.force_authenticate(user=owner)
    # mixed payment
    ok = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'mix-1',
        'lines': [{'product': str(p1.id), 'quantity': '2', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '50.00'}, {'method': 'CARD', 'amount': '50.00', 'reference': 'AUTH1'}],
    }, format='json')
    assert ok.status_code == 201
    assert ok.json()['total'] == '100.00'

    # insufficient stock
    bad = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'stock-1',
        'lines': [{'product': str(p1.id), 'quantity': '999', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '49950.00'}],
    }, format='json')
    assert bad.status_code == 400
    p1.refresh_from_db()
    assert p1.stock_qty == Decimal('8.000')


@pytest.mark.django_db
def test_idempotency_conflict_same_key_different_payload():
    company, branch, owner, terminal, register, session, p1, p2 = setup_sale_env()
    client = APIClient(); client.force_authenticate(user=owner)
    base = {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'conflict-1',
        'lines': [{'product': str(p1.id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '50.00'}],
    }
    ok = client.post('/api/v1/sales/confirm/', base, format='json')
    assert ok.status_code == 201
    bad = base.copy()
    bad['lines'] = [{'product': str(p2.id), 'quantity': '1', 'discount_amount': '0.00'}]
    res = client.post('/api/v1/sales/confirm/', bad, format='json')
    assert res.status_code == 400
    assert Sale.objects.count() == 1


@pytest.mark.django_db
def test_void_sale_creates_compensations():
    company, branch, owner, terminal, register, session, p1, _ = setup_sale_env()
    client = APIClient(); client.force_authenticate(user=owner)
    res = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'void-1',
        'lines': [{'product': str(p1.id), 'quantity': '2', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '100.00'}],
    }, format='json')
    assert res.status_code == 201
    sale_id = res.json()['id']
    p1.refresh_from_db(); assert p1.stock_qty == Decimal('8.000')

    void = client.post(f'/api/v1/sales/{sale_id}/void/', {'reason': 'Error de cajero'}, format='json')
    assert void.status_code == 200
    assert void.json()['status'] == 'VOIDED'
    p1.refresh_from_db(); assert p1.stock_qty == Decimal('10.000')
    assert InventoryMovement.objects.filter(reference_type='SALE_VOID', reference_id=sale_id).count() == 1


@pytest.mark.django_db
def test_void_mixed_payment_marks_payments_voided_and_refunds_cash_only():
    company, branch, owner, terminal, register, session, p1, _ = setup_sale_env()
    client = APIClient(); client.force_authenticate(user=owner)
    res = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'void-mix-1',
        'lines': [{'product': str(p1.id), 'quantity': '2', 'discount_amount': '0.00'}],
        'payments': [
            {'method': 'CASH', 'amount': '60.00'},
            {'method': 'CARD', 'amount': '40.00', 'reference': 'AUTH99'},
        ],
    }, format='json')
    assert res.status_code == 201
    sale_id = res.json()['id']
    void = client.post(f'/api/v1/sales/{sale_id}/void/', {'reason': 'Cliente devolvió'}, format='json')
    assert void.status_code == 200
    sale = Sale.objects.get(id=sale_id)
    assert sale.status == 'VOIDED'
    payments = list(Payment.objects.filter(sale_id=sale_id))
    assert all(p.status == 'VOIDED' for p in payments)
    # only cash refund movement
    from apps.cash.models import CashMovement
    refunds = CashMovement.objects.filter(reference_type='SALE_VOID', reference_id=sale_id, movement_type='REFUND')
    assert refunds.count() == 1
    assert refunds.first().amount == Decimal('60.00')


@pytest.mark.django_db
def test_confirm_sale_rollback_on_failure(monkeypatch):
    company, branch, owner, terminal, register, session, p1, _ = setup_sale_env()
    client = APIClient(); client.force_authenticate(user=owner)

    from apps.sales import services
    real_create = services.InventoryMovement.objects.create
    def boom(*args, **kwargs):
        if kwargs.get('movement_type') == services.InventoryMovement.TYPE_SALE:
            raise RuntimeError('boom')
        return real_create(*args, **kwargs)
    monkeypatch.setattr(services.InventoryMovement.objects, 'create', boom)

    payload = {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'rollback-1',
        'lines': [{'product': str(p1.id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '50.00'}],
    }
    with pytest.raises(RuntimeError):
        client.post('/api/v1/sales/confirm/', payload, format='json')

    p1.refresh_from_db()
    assert p1.stock_qty == Decimal('10.000')
    assert Sale.objects.count() == 0
    assert Payment.objects.count() == 0
    assert InventoryMovement.objects.count() == 0
