import pytest
from decimal import Decimal
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Product
from apps.cash.models import Terminal, CashRegister, CashSession, CashMovement
from apps.inventory.models import InventoryMovement
from apps.purchases.models import Supplier, PurchaseOrder, PurchaseOrderLine, GoodsReceipt, GoodsReceiptLine, SupplierPayable, SupplierPayableEntry, SupplierPayment


def setup():
    company = Company.objects.create(name='A')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='owner', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER, is_active=True)
    supplier = Supplier.objects.create(company=company, name='Sup')
    product = Product.objects.create(company=company, sku='P1', name='P1', price=Decimal('10.00'), cost=Decimal('5.00'), stock_qty=Decimal('1.000'), track_inventory=True)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('100.00'), expected_amount=Decimal('100.00'))
    return company, branch, owner, supplier, product, session


@pytest.mark.django_db(transaction=True)
def test_goods_receipt_is_atomic_on_mid_failure(monkeypatch):
    company, branch, owner, supplier, product, session = setup()
    po = PurchaseOrder.objects.create(company=company, branch=branch, supplier=supplier, created_by=owner, status=PurchaseOrder.STATUS_CONFIRMED)
    pol = PurchaseOrderLine.objects.create(order=po, product=product, qty_ordered=Decimal('2.000'), unit_cost=Decimal('5.00'))

    # Fail after inventory movement/stock update by breaking payable creation
    import apps.purchases.services as svc
    def boom(*args, **kwargs):
        raise RuntimeError('boom-receipt')
    monkeypatch.setattr(svc, 'create_payable_from_receipt', boom)

    client = APIClient(); client.force_authenticate(user=owner)
    with pytest.raises(RuntimeError):
        client.post(f'/api/v1/purchase-orders/{po.id}/receive/', {
            'idempotency_key': 'rcv-atomic-1',
            'lines': [{'purchase_order_line': str(pol.id), 'qty_received': '2.000'}],
            'notes': ''
        }, format='json')

    assert GoodsReceipt.objects.filter(company=company).count() == 0
    assert GoodsReceiptLine.objects.count() == 0
    assert InventoryMovement.objects.filter(company=company, reference_type='PURCHASE_RECEIPT').count() == 0
    product.refresh_from_db()
    assert Decimal(product.stock_qty) == Decimal('1.000')
    pol.refresh_from_db()
    assert Decimal(pol.qty_received) == Decimal('0.000')
    po.refresh_from_db()
    assert po.status == PurchaseOrder.STATUS_CONFIRMED
    assert SupplierPayable.objects.filter(company=company).count() == 0


@pytest.mark.django_db(transaction=True)
def test_supplier_payment_is_atomic_on_mid_failure(monkeypatch):
    company, branch, owner, supplier, product, session = setup()
    # create payable
    payable = SupplierPayable.objects.create(company=company, supplier=supplier, total_amount=Decimal('50.00'), status='OPEN', source_type='MANUAL', source_id='x')
    SupplierPayableEntry.objects.create(payable=payable, company=company, entry_type='DEBIT', amount=Decimal('50.00'), reference_type='MANUAL', reference_id='x', note='init')

    real_create = CashMovement.objects.create
    def boom(*args, **kwargs):
        if kwargs.get('reference_type') == 'SUPPLIER_PAYMENT':
            raise RuntimeError('boom-pay')
        return real_create(*args, **kwargs)
    monkeypatch.setattr(CashMovement.objects, 'create', boom)

    client = APIClient(); client.force_authenticate(user=owner)
    with pytest.raises(RuntimeError):
        client.post('/api/v1/supplier-payments/', {
            'company': str(company.id),
            'branch': str(branch.id),
            'supplier': str(supplier.id),
            'cash_session': str(session.id),
            'amount': '20.00',
            'method': 'CASH',
            'idempotency_key': 'pay-atomic-1',
        }, format='json')

    assert SupplierPayment.objects.filter(company=company).count() == 0
    assert SupplierPayableEntry.objects.filter(payable=payable, entry_type='CREDIT').count() == 0
    payable.refresh_from_db()
    # balance should remain unchanged
    # (model may store balance or compute; check entries)
    credit_sum = SupplierPayableEntry.objects.filter(payable=payable, entry_type='CREDIT').aggregate(s=__import__('django.db.models').db.models.Sum('amount'))['s'] or Decimal('0')
    assert credit_sum == Decimal('0')
    assert CashMovement.objects.filter(company=company, reference_type='SUPPLIER_PAYMENT').count() == 0
    session.refresh_from_db()
    assert Decimal(session.expected_amount) == Decimal('100.00')
