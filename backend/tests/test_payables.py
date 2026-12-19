import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model

from apps.tenancy.models import Company, Branch
from apps.identity.models import Membership
from apps.catalog.models import Product
from apps.cash.models import CashRegister, CashSession, Terminal
from apps.purchases.models import SupplierPayable, SupplierPayableEntry, SupplierPayment
from apps.cash.models import CashMovement

User = get_user_model()


def setup():
    owner = User.objects.create_user(username='payowner', password='x')
    company = Company.objects.create(name='PayCo')
    branch = Branch.objects.create(company=company, name='Main', code='M')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER, is_active=True)
    product = Product.objects.create(company=company, sku='PP1', barcode='PP1', name='Aceite', cost=Decimal('100.00'), price=Decimal('150.00'), stock_qty=Decimal('5.000'), is_active=True)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, status=CashSession.STATUS_OPEN, opening_amount=Decimal('1000.00'), expected_amount=Decimal('1000.00'))
    return owner, company, branch, product, session


@pytest.mark.django_db
def test_receipt_creates_payable_and_payment_reduces_balance():
    owner, company, branch, product, session = setup()
    api = APIClient(); api.force_authenticate(user=owner)
    sup = api.post('/api/v1/suppliers/', {'company': str(company.id), 'name':'ProvPay'}, format='json').data
    po = api.post('/api/v1/purchase-orders/', {
        'company': str(company.id), 'branch': str(branch.id), 'supplier': sup['id'],
        'idempotency_key': 'po-pay-1',
        'lines': [{'product': str(product.id), 'qty_ordered': '2.000', 'unit_cost': '100.00'}]
    }, format='json').data
    api.post(f"/api/v1/purchase-orders/{po['id']}/confirm/")
    r = api.post(f"/api/v1/purchase-orders/{po['id']}/receive/", {
        'idempotency_key': 'rc-pay-1',
        'lines': [{'purchase_order_line': po['lines'][0]['id'], 'qty_received': '2.000'}]
    }, format='json')
    assert r.status_code == 201

    payables = api.get(f"/api/v1/supplier-payables/?company={company.id}")
    assert payables.status_code == 200
    p = payables.data['results'][0]
    assert Decimal(p['total_amount']) == Decimal('200.00')
    assert Decimal(p['balance']) == Decimal('200.00')
    assert p['status'] == 'OPEN'

    # partial payment
    pay = api.post('/api/v1/supplier-payments/', {
        'company': str(company.id), 'branch': str(branch.id), 'supplier': sup['id'],
        'amount': '50.00', 'method': 'CASH', 'cash_session': str(session.id),
        'idempotency_key': 'pay-1',
        'allocations': [{'payable_id': p['id'], 'amount': '50.00'}]
    }, format='json')
    assert pay.status_code == 201

    payables2 = api.get(f"/api/v1/supplier-payables/?company={company.id}")
    p2 = payables2.data['results'][0]
    assert Decimal(p2['balance']) == Decimal('150.00')
    assert p2['status'] == 'PARTIAL'
    assert CashMovement.objects.filter(company=company, reference_type='SUPPLIER_PAYMENT', movement_type=CashMovement.TYPE_OUT).count() == 1

    # idempotent retry
    pay_retry = api.post('/api/v1/supplier-payments/', {
        'company': str(company.id), 'branch': str(branch.id), 'supplier': sup['id'],
        'amount': '50.00', 'method': 'CASH', 'cash_session': str(session.id),
        'idempotency_key': 'pay-1',
        'allocations': [{'payable_id': p['id'], 'amount': '50.00'}]
    }, format='json')
    assert pay_retry.status_code == 200
    assert SupplierPayment.objects.filter(company=company).count() == 1
    assert CashMovement.objects.filter(company=company, reference_type='SUPPLIER_PAYMENT').count() == 1

    # overpay blocked
    bad = api.post('/api/v1/supplier-payments/', {
        'company': str(company.id), 'branch': str(branch.id), 'supplier': sup['id'],
        'amount': '999.00', 'method': 'CASH', 'cash_session': str(session.id),
        'idempotency_key': 'pay-bad',
        'allocations': [{'payable_id': p['id'], 'amount': '999.00'}]
    }, format='json')
    assert bad.status_code == 400
