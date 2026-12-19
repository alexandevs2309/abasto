import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model

from apps.tenancy.models import Company, Branch
from apps.identity.models import Membership
from apps.catalog.models import Product
from apps.inventory.models import InventoryMovement
from apps.purchases.models import PurchaseOrder, GoodsReceipt

User = get_user_model()


def setup_data():
    owner = User.objects.create_user(username='powner', password='x')
    company = Company.objects.create(name='CompraCo')
    branch = Branch.objects.create(company=company, name='Centro', code='CEN')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER, is_active=True)
    product = Product.objects.create(company=company, sku='P1', barcode='P1', name='Arroz', cost=Decimal('50.00'), price=Decimal('80.00'), stock_qty=Decimal('10.000'), min_stock=Decimal('1.000'), is_active=True)
    return owner, company, branch, product


@pytest.mark.django_db
def test_supplier_crud_and_company_scope():
    owner, company, branch, product = setup_data()
    other = User.objects.create_user(username='pother', password='x')
    other_co = Company.objects.create(name='OtherCo')
    Membership.objects.create(user=other, company=other_co, role=Membership.ROLE_OWNER, is_active=True)

    api = APIClient(); api.force_authenticate(user=owner)
    r = api.post('/api/v1/suppliers/', {'company': str(company.id), 'name':'Proveedor 1', 'tax_id':'101010101'}, format='json')
    assert r.status_code == 201
    supplier_id = r.data['id']

    r2 = api.get(f'/api/v1/suppliers/?company={company.id}')
    assert r2.status_code == 200
    assert len(r2.data['results']) == 1

    # other company cannot see it
    api2 = APIClient(); api2.force_authenticate(user=other)
    r3 = api2.get(f'/api/v1/suppliers/?company={company.id}')
    assert r3.status_code == 200
    assert len(r3.data['results']) == 0

    # cannot create in other company
    r4 = api2.post('/api/v1/suppliers/', {'company': str(company.id), 'name':'X'}, format='json')
    assert r4.status_code in (403, 404)


@pytest.mark.django_db
def test_purchase_order_receive_partial_updates_inventory_once():
    owner, company, branch, product = setup_data()
    api = APIClient(); api.force_authenticate(user=owner)
    sup = api.post('/api/v1/suppliers/', {'company': str(company.id), 'name':'Proveedor 2'}, format='json').data

    po = api.post('/api/v1/purchase-orders/', {
        'company': str(company.id), 'branch': str(branch.id), 'supplier': sup['id'],
        'idempotency_key': 'po-1',
        'lines': [{'product': str(product.id), 'qty_ordered': '10.000', 'unit_cost': '60.00'}]
    }, format='json')
    assert po.status_code == 201
    order_id = po.data['id']
    line_id = po.data['lines'][0]['id']
    assert po.data['status'] == 'DRAFT'
    assert Decimal(po.data['total']) == Decimal('600.00')

    # confirm
    c = api.post(f'/api/v1/purchase-orders/{order_id}/confirm/')
    assert c.status_code == 200
    assert c.data['status'] == 'CONFIRMED'

    # partial receive
    r1 = api.post(f'/api/v1/purchase-orders/{order_id}/receive/', {
        'idempotency_key': 'rc-1',
        'lines': [{'purchase_order_line': line_id, 'qty_received': '4.000'}]
    }, format='json')
    assert r1.status_code == 201
    order = PurchaseOrder.objects.get(id=order_id)
    product.refresh_from_db()
    assert order.status == 'PARTIALLY_RECEIVED'
    assert product.stock_qty == Decimal('14.000')
    assert product.cost == Decimal('60.00')
    assert InventoryMovement.objects.filter(company=company, reference_type='PURCHASE_RECEIPT').count() == 1

    # idempotent retry same receipt
    r1b = api.post(f'/api/v1/purchase-orders/{order_id}/receive/', {
        'idempotency_key': 'rc-1',
        'lines': [{'purchase_order_line': line_id, 'qty_received': '4.000'}]
    }, format='json')
    assert r1b.status_code == 200
    product.refresh_from_db()
    assert product.stock_qty == Decimal('14.000')
    assert GoodsReceipt.objects.filter(company=company).count() == 1

    # receive remaining
    r2 = api.post(f'/api/v1/purchase-orders/{order_id}/receive/', {
        'idempotency_key': 'rc-2',
        'lines': [{'purchase_order_line': line_id, 'qty_received': '6.000'}]
    }, format='json')
    assert r2.status_code == 201
    order.refresh_from_db(); product.refresh_from_db()
    assert order.status == 'RECEIVED'
    assert product.stock_qty == Decimal('20.000')

    # cannot over-receive
    r3 = api.post(f'/api/v1/purchase-orders/{order_id}/receive/', {
        'idempotency_key': 'rc-3',
        'lines': [{'purchase_order_line': line_id, 'qty_received': '1.000'}]
    }, format='json')
    assert r3.status_code == 400


@pytest.mark.django_db
def test_supplier_payment_void_reverses_payable_and_cash_and_summary():
    owner, company, branch, product = setup_data()
    from apps.cash.models import CashRegister, CashSession, CashMovement

    api = APIClient(); api.force_authenticate(user=owner)
    sup = api.post('/api/v1/suppliers/', {'company': str(company.id), 'name':'Proveedor 3'}, format='json').data

    # create payable via PO receipt
    po = api.post('/api/v1/purchase-orders/', {
        'company': str(company.id), 'branch': str(branch.id), 'supplier': sup['id'],
        'idempotency_key': 'po-pay-1',
        'lines': [{'product': str(product.id), 'qty_ordered': '5.000', 'unit_cost': '50.00'}]
    }, format='json')
    assert po.status_code == 201
    order_id = po.data['id']
    line_id = po.data['lines'][0]['id']
    api.post(f'/api/v1/purchase-orders/{order_id}/confirm/')
    rc = api.post(f'/api/v1/purchase-orders/{order_id}/receive/', {
        'idempotency_key': 'rc-pay-1',
        'lines': [{'purchase_order_line': line_id, 'qty_received': '5.000'}]
    }, format='json')
    assert rc.status_code == 201

    payables = api.get(f'/api/v1/supplier-payables/?company={company.id}&supplier={sup["id"]}')
    assert payables.status_code == 200
    assert len(payables.data['results']) == 1
    payable = payables.data['results'][0]
    assert Decimal(payable['balance']) == Decimal('250.00')

    # open cash session
    from apps.cash.models import Terminal
    terminal = Terminal.objects.create(company=company, branch=branch, name='T1', code='T1')
    reg = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=reg, opened_by=owner, opening_amount=Decimal('1000.00'), status=CashSession.STATUS_OPEN)

    pay = api.post('/api/v1/supplier-payments/', {
        'company': str(company.id), 'branch': str(branch.id), 'supplier': sup['id'],
        'amount': '100.00', 'method': 'CASH', 'idempotency_key': 'sp-1', 'cash_session': str(session.id),
        'allocations': [{'payable_id': payable['id'], 'amount': '100.00'}]
    }, format='json')
    assert pay.status_code == 201
    payment_id = pay.data['id']
    assert pay.data['status'] == 'POSTED'

    payables2 = api.get(f'/api/v1/supplier-payables/?company={company.id}&supplier={sup["id"]}')
    assert Decimal(payables2.data['results'][0]['balance']) == Decimal('150.00')
    assert CashMovement.objects.filter(company=company, reference_type='SUPPLIER_PAYMENT', reference_id=payment_id).count() == 1

    # summary
    summ = api.get(f'/api/v1/supplier-payables/summary/?company={company.id}&supplier={sup["id"]}')
    assert summ.status_code == 200
    row = summ.data['results'][0]
    assert row['supplier_id'] == sup['id']
    assert Decimal(row['balance']) == Decimal('150.00')

    # void
    v = api.post(f'/api/v1/supplier-payments/{payment_id}/void/', {}, format='json')
    assert v.status_code == 200
    assert v.data['status'] == 'VOIDED'

    payables3 = api.get(f'/api/v1/supplier-payables/?company={company.id}&supplier={sup["id"]}')
    assert Decimal(payables3.data['results'][0]['balance']) == Decimal('250.00')
    assert CashMovement.objects.filter(company=company, reference_type='SUPPLIER_PAYMENT_VOID', reference_id=payment_id).count() == 1

    # idempotent void
    v2 = api.post(f'/api/v1/supplier-payments/{payment_id}/void/', {}, format='json')
    assert v2.status_code == 200
    assert CashMovement.objects.filter(company=company, reference_type='SUPPLIER_PAYMENT_VOID', reference_id=payment_id).count() == 1

    # summary after void
    summ2 = api.get(f'/api/v1/supplier-payables/summary/?company={company.id}')
    assert Decimal(summ2.data['results'][0]['balance']) == Decimal('250.00')
