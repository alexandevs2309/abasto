import pytest
from decimal import Decimal
from django.db.models import Sum
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Product
from apps.cash.models import Terminal, CashRegister, CashSession, CashMovement
from apps.inventory.models import InventoryMovement
from apps.sales.models import Sale, Payment


def setup():
    company = Company.objects.create(name='A')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='owner', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER, is_active=True)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('100.00'), expected_amount=Decimal('100.00'))
    product = Product.objects.create(company=company, sku='P1', name='P1', price=Decimal('10.00'), stock_qty=Decimal('5.000'), track_inventory=True)
    return company, branch, owner, terminal, register, session, product


@pytest.mark.django_db(transaction=True)
def test_sale_confirm_is_atomic_on_mid_failure(monkeypatch):
    company, branch, owner, terminal, register, session, product = setup()
    client = APIClient(); client.force_authenticate(user=owner)

    real_create = CashMovement.objects.create
    def boom(*args, **kwargs):
        if kwargs.get('movement_type') == CashMovement.TYPE_SALE:
            raise RuntimeError('boom-mid-sale')
        return real_create(*args, **kwargs)

    monkeypatch.setattr(CashMovement.objects, 'create', boom)

    payload = {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'atomic-fail-1',
        'lines': [{'product': str(product.id), 'quantity': '2', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '20.00'}],
    }
    with pytest.raises(RuntimeError):
        client.post('/api/v1/sales/confirm/', payload, format='json')

    # No partial persistence
    assert Sale.objects.filter(company=company).count() == 0
    assert Payment.objects.filter(company=company).count() == 0
    assert InventoryMovement.objects.filter(company=company).count() == 0
    assert CashMovement.objects.filter(company=company, movement_type=CashMovement.TYPE_SALE).count() == 0
    product.refresh_from_db()
    assert Decimal(product.stock_qty) == Decimal('5.000')
    session.refresh_from_db()
    assert Decimal(session.expected_amount) == Decimal('100.00')
