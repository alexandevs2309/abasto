import pytest
from decimal import Decimal
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Product
from apps.inventory.models import InventoryMovement


def setup_env():
    company = Company.objects.create(name='InvCo2')
    branch = Branch.objects.create(company=company, code='S1', name='Sucursal 1')
    branch2 = Branch.objects.create(company=company, code='S2', name='Sucursal 2')
    owner = User.objects.create_user(username='owner2_inv', password='pass12345')
    cashier = User.objects.create_user(username='cash2_inv', password='pass12345')
    outsider = User.objects.create_user(username='outsider_inv', password='pass12345')
    Membership.objects.create(user=owner, company=company, branch=branch, role=Membership.ROLE_OWNER)
    Membership.objects.create(user=cashier, company=company, branch=branch, role=Membership.ROLE_CASHIER)
    other = Company.objects.create(name='OtherInv')
    Membership.objects.create(user=outsider, company=other, role=Membership.ROLE_OWNER)
    p = Product.objects.create(company=company, sku='INV-2', name='Producto 2', price=Decimal('10.00'), cost=Decimal('5.00'), stock_qty=Decimal('10.000'), track_inventory=True)
    p_other = Product.objects.create(company=other, sku='OTH-1', name='Otro', price=Decimal('10.00'), cost=Decimal('5.00'), stock_qty=Decimal('10.000'), track_inventory=True)
    return company, branch, branch2, owner, cashier, outsider, other, p, p_other


@pytest.mark.django_db
def test_unauthenticated_rejected():
    client = APIClient()
    res = client.get('/api/v1/inventory-movements/')
    assert res.status_code in (401, 403)


@pytest.mark.django_db
def test_cashier_cannot_create_manual_movement_but_can_read():
    company, branch, branch2, owner, cashier, outsider, other, p, p_other = setup_env()
    client = APIClient(); client.force_authenticate(user=cashier)
    res = client.post('/api/v1/inventory-movements/', {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id),
        'movement_type': 'IN', 'quantity': '1.000', 'idempotency_key': 'cashier-1'
    }, format='json')
    assert res.status_code == 403
    r2 = client.get('/api/v1/inventory-movements/')
    assert r2.status_code == 200


@pytest.mark.django_db
def test_cross_company_cannot_read_or_create():
    company, branch, branch2, owner, cashier, outsider, other, p, p_other = setup_env()
    # create one movement in company
    client = APIClient(); client.force_authenticate(user=owner)
    res = client.post('/api/v1/inventory-movements/', {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id),
        'movement_type': 'IN', 'quantity': '1.000', 'idempotency_key': 'cross-1'
    }, format='json')
    assert res.status_code == 201
    mov_id = res.json()['id']

    client.force_authenticate(user=outsider)
    r = client.get('/api/v1/inventory-movements/')
    assert r.status_code == 200
    assert len(r.json()['results']) == 0
    r2 = client.get(f'/api/v1/inventory-movements/{mov_id}/')
    assert r2.status_code == 404
    r3 = client.post('/api/v1/inventory-movements/', {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id),
        'movement_type': 'IN', 'quantity': '1.000', 'idempotency_key': 'cross-2'
    }, format='json')
    assert r3.status_code in (400, 403, 404)


@pytest.mark.django_db
def test_branch_foreign_to_company_rejected():
    company, branch, branch2, owner, cashier, outsider, other, p, p_other = setup_env()
    other_branch = Branch.objects.create(company=other, code='X1', name='X')
    client = APIClient(); client.force_authenticate(user=owner)
    res = client.post('/api/v1/inventory-movements/', {
        'company': str(company.id), 'branch': str(other_branch.id), 'product': str(p.id),
        'movement_type': 'IN', 'quantity': '1.000', 'idempotency_key': 'bad-branch'
    }, format='json')
    assert res.status_code == 400
    p.refresh_from_db(); assert p.stock_qty == Decimal('10.000')


@pytest.mark.django_db
def test_idempotency_same_key_same_payload_returns_same_movement():
    company, branch, branch2, owner, cashier, outsider, other, p, p_other = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    payload = {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id),
        'movement_type': 'IN', 'quantity': '2.000', 'note': 'same', 'idempotency_key': 'idem-1'
    }
    r1 = client.post('/api/v1/inventory-movements/', payload, format='json')
    r2 = client.post('/api/v1/inventory-movements/', payload, format='json')
    assert r1.status_code == 201
    assert r2.status_code == 201
    assert r1.json()['id'] == r2.json()['id']
    p.refresh_from_db()
    assert p.stock_qty == Decimal('12.000')
    assert InventoryMovement.objects.filter(company=company, idempotency_key='idem-1').count() == 1


@pytest.mark.django_db
def test_idempotency_same_key_different_payload_conflict():
    company, branch, branch2, owner, cashier, outsider, other, p, p_other = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    payload = {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id),
        'movement_type': 'IN', 'quantity': '2.000', 'note': 'same', 'idempotency_key': 'idem-2'
    }
    r1 = client.post('/api/v1/inventory-movements/', payload, format='json')
    assert r1.status_code == 201
    payload['quantity'] = '3.000'
    r2 = client.post('/api/v1/inventory-movements/', payload, format='json')
    assert r2.status_code == 400
    p.refresh_from_db(); assert p.stock_qty == Decimal('12.000')


@pytest.mark.django_db
def test_list_filters_and_ordering():
    company, branch, branch2, owner, cashier, outsider, other, p, p_other = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    # create movements
    for i, t in enumerate(['IN', 'OUT']):
        qty = '2.000' if t == 'IN' else '1.000'
        r = client.post('/api/v1/inventory-movements/', {
            'company': str(company.id), 'branch': str(branch.id), 'product': str(p.id),
            'movement_type': t, 'quantity': qty, 'idempotency_key': f'list-{i}', 'note': 'n'
        }, format='json')
        assert r.status_code == 201
    res = client.get(f'/api/v1/inventory-movements/?product={p.id}&movement_type=IN')
    assert res.status_code == 200
    data = res.json()['results']
    assert len(data) == 1
    assert data[0]['movement_type'] == 'IN'
    assert data[0]['product_sku'] == 'INV-2'
