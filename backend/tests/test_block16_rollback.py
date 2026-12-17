import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Product
from apps.cash.models import Terminal, CashRegister, CashSession, CashMovement
from apps.sales.models import Sale, Payment
from apps.inventory.models import InventoryMovement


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
def test_rollback_on_payment_create_failure(monkeypatch):
    company, branch, owner, terminal, session, product = setup()
    client = APIClient(); client.force_authenticate(user=owner)

    real_create = Payment.objects.create
    def boom(*args, **kwargs):
        raise RuntimeError('boom-pay')
    monkeypatch.setattr(Payment.objects, 'create', boom)

    with pytest.raises(RuntimeError):
        client.post('/api/v1/sales/confirm/', {
            'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
            'cash_session': str(session.id), 'idempotency_key': 'rb-pay',
            'lines': [{'product': str(product.id), 'quantity': '1', 'discount_amount': '0.00'}],
            'payments': [{'method': 'CASH', 'amount': '10.00'}],
        }, format='json')

    assert Sale.objects.count() == 0
    assert Payment.objects.count() == 0
    assert InventoryMovement.objects.count() == 0
    assert CashMovement.objects.count() == 0
    product.refresh_from_db()
    assert product.stock_qty == Decimal('10.000')


@pytest.mark.django_db
def test_rollback_on_cash_movement_failure(monkeypatch):
    company, branch, owner, terminal, session, product = setup()
    client = APIClient(); client.force_authenticate(user=owner)

    real_create = CashMovement.objects.create
    def boom(*args, **kwargs):
        raise RuntimeError('boom-cash')
    monkeypatch.setattr(CashMovement.objects, 'create', boom)

    with pytest.raises(RuntimeError):
        client.post('/api/v1/sales/confirm/', {
            'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
            'cash_session': str(session.id), 'idempotency_key': 'rb-cash',
            'lines': [{'product': str(product.id), 'quantity': '1', 'discount_amount': '0.00'}],
            'payments': [{'method': 'CASH', 'amount': '10.00'}],
        }, format='json')

    assert Sale.objects.count() == 0
    assert InventoryMovement.objects.count() == 0
    product.refresh_from_db()
    assert product.stock_qty == Decimal('10.000')
