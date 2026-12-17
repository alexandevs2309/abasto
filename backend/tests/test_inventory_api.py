import pytest
from decimal import Decimal
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Product
from apps.inventory.models import InventoryMovement


def setup_env():
    company = Company.objects.create(name='InvCo')
    branch = Branch.objects.create(company=company, code='S1', name='Sucursal 1')
    owner = User.objects.create_user(username='owner_inv', password='pass12345')
    supervisor = User.objects.create_user(username='sup_inv', password='pass12345')
    cashier = User.objects.create_user(username='cash_inv', password='pass12345')
    Membership.objects.create(user=owner, company=company, branch=branch, role=Membership.ROLE_OWNER)
    Membership.objects.create(user=supervisor, company=company, branch=branch, role=Membership.ROLE_SUPERVISOR)
    Membership.objects.create(user=cashier, company=company, branch=branch, role=Membership.ROLE_CASHIER)
    p = Product.objects.create(company=company, sku='INV-1', name='Producto Inv', price=Decimal('10.00'), cost=Decimal('5.00'), stock_qty=Decimal('10.000'), track_inventory=True)
    p2 = Product.objects.create(company=company, sku='INV-NT', name='No Track', price=Decimal('10.00'), cost=Decimal('5.00'), stock_qty=Decimal('0.000'), track_inventory=False)
    inactive = Product.objects.create(company=company, sku='INV-OFF', name='Inactivo', price=Decimal('10.00'), cost=Decimal('5.00'), stock_qty=Decimal('3.000'), track_inventory=True, is_active=False)
    return company, branch, owner, supervisor, cashier, p, p2, inactive


def post_move(client, payload):
    return client.post('/api/v1/inventory-movements/', payload, format='json')


@pytest.mark.django_db
def test_manual_in_creates_movement_and_updates_stock():
    company, branch, owner, supervisor, cashier, p, p2, inactive = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    res = post_move(client, {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id),
        'movement_type': 'IN', 'quantity': '5.000', 'note': 'Compra', 'idempotency_key': 'in-1'
    })
    assert res.status_code == 201
    data = res.json()
    assert data['movement_type'] == 'IN'
    assert Decimal(data['quantity']) == Decimal('5.000')
    assert Decimal(data['resulting_stock']) == Decimal('15.000')
    p.refresh_from_db()
    assert p.stock_qty == Decimal('15.000')
    assert InventoryMovement.objects.filter(company=company, reference_type='MANUAL').count() == 1


@pytest.mark.django_db
def test_manual_out_creates_negative_movement_and_updates_stock():
    company, branch, owner, supervisor, cashier, p, p2, inactive = setup_env()
    client = APIClient(); client.force_authenticate(user=supervisor)
    res = post_move(client, {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id),
        'movement_type': 'OUT', 'quantity': '3.000', 'note': 'Merma', 'idempotency_key': 'out-1'
    })
    assert res.status_code == 201
    data = res.json()
    assert Decimal(data['quantity']) == Decimal('-3.000')
    assert Decimal(data['resulting_stock']) == Decimal('7.000')
    p.refresh_from_db()
    assert p.stock_qty == Decimal('7.000')


@pytest.mark.django_db
def test_adjustment_positive_and_negative_and_reason_required():
    company, branch, owner, supervisor, cashier, p, p2, inactive = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    # missing reason
    bad = post_move(client, {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id),
        'movement_type': 'ADJUSTMENT', 'quantity': '2.000', 'note': '', 'idempotency_key': 'adj-bad'
    })
    assert bad.status_code == 400
    # positive adjustment
    ok = post_move(client, {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id),
        'movement_type': 'ADJUSTMENT', 'quantity': '2.000', 'note': 'Conteo físico +2', 'idempotency_key': 'adj-pos'
    })
    assert ok.status_code == 201
    p.refresh_from_db(); assert p.stock_qty == Decimal('12.000')
    # negative adjustment
    ok2 = post_move(client, {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id),
        'movement_type': 'ADJUSTMENT', 'quantity': '-1.500', 'note': 'Conteo físico -1.5', 'idempotency_key': 'adj-neg'
    })
    assert ok2.status_code == 201
    p.refresh_from_db(); assert p.stock_qty == Decimal('10.500')


@pytest.mark.django_db
def test_out_rejects_negative_stock():
    company, branch, owner, supervisor, cashier, p, p2, inactive = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    res = post_move(client, {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id),
        'movement_type': 'OUT', 'quantity': '999.000', 'note': 'too much', 'idempotency_key': 'out-too-much'
    })
    assert res.status_code == 400
    p.refresh_from_db()
    assert p.stock_qty == Decimal('10.000')
    assert InventoryMovement.objects.filter(company=company).count() == 0


@pytest.mark.django_db
def test_cannot_move_inactive_or_untracked_product():
    company, branch, owner, supervisor, cashier, p, p2, inactive = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    r1 = post_move(client, {'company': str(company.id), 'branch': str(branch.id), 'product': str(inactive.id), 'movement_type': 'IN', 'quantity': '1.000', 'idempotency_key': 'inactive-1'})
    r2 = post_move(client, {'company': str(company.id), 'branch': str(branch.id), 'product': str(p2.id), 'movement_type': 'IN', 'quantity': '1.000', 'idempotency_key': 'notrack-1'})
    assert r1.status_code == 400
    assert r2.status_code == 400


@pytest.mark.django_db
def test_invalid_quantity_rejected():
    company, branch, owner, supervisor, cashier, p, p2, inactive = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    for qty in ['0', '-1', 'abc']:
        res = post_move(client, {'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id), 'movement_type': 'IN', 'quantity': qty, 'idempotency_key': f'bad-{qty}'})
        assert res.status_code == 400


@pytest.mark.django_db
def test_manual_sale_or_return_type_rejected():
    company, branch, owner, supervisor, cashier, p, p2, inactive = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    for t in ['SALE', 'RETURN']:
        res = post_move(client, {'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id), 'movement_type': t, 'quantity': '1.000', 'idempotency_key': f'type-{t}'})
        assert res.status_code == 400
