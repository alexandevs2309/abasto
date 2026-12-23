import pytest
from decimal import Decimal
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Category, Product
from apps.customers.models import Customer
from apps.cash.models import Terminal, CashRegister, CashSession
from apps.purchases.models import Supplier, PurchaseOrder, SupplierPayable, SupplierPayment
from apps.expenses.models import ExpenseCategory, Expense


def setup(name, prefix):
    co = Company.objects.create(name=name)
    br = Branch.objects.create(company=co, code=f'{prefix}B', name=f'{prefix}B')
    u = User.objects.create_user(username=f'{prefix}_owner', password='pass12345')
    Membership.objects.create(user=u, company=co, role=Membership.ROLE_OWNER, is_active=True)
    t = Terminal.objects.create(company=co, branch=br, code=f'{prefix}T', name=f'{prefix}T')
    r = CashRegister.objects.create(company=co, branch=br, terminal=t, name=f'{prefix}R')
    s = CashSession.objects.create(company=co, branch=br, cash_register=r, opened_by=u, opening_amount=Decimal('0'), expected_amount=Decimal('0'))
    cat = Category.objects.create(company=co, name=f'{prefix}Cat')
    p = Product.objects.create(company=co, category=cat, sku=f'{prefix}SKU', name=f'{prefix}P', price=Decimal('10.00'), stock_qty=Decimal('10.000'), track_inventory=True)
    cust = Customer.objects.create(company=co, name=f'{prefix}Cust')
    sup = Supplier.objects.create(company=co, name=f'{prefix}Sup')
    ec = ExpenseCategory.objects.create(company=co, name=f'{prefix}EC')
    exp = Expense.objects.create(company=co, branch=br, category=ec, description='e', amount=Decimal('5.00'), created_by=u)
    po = PurchaseOrder.objects.create(company=co, branch=br, supplier=sup, created_by=u, status='CONFIRMED')
    return dict(company=co, branch=br, user=u, terminal=t, register=r, session=s, product=p, customer=cust, supplier=sup, expense_category=ec, expense=exp, po=po)


def auth_client(company, username):
    u = User.objects.create_user(username=username, password='pass12345')
    Membership.objects.create(user=u, company=company, role=Membership.ROLE_ADMIN, is_active=True)
    c = APIClient(); c.force_authenticate(user=u)
    return c


@pytest.mark.django_db
def test_cross_company_patch_delete_supplier():
    a=setup('A','s2a'); b=setup('B','s2b')
    c=auth_client(a['company'],'s2_att')
    r1=c.patch(f"/api/v1/suppliers/{b['supplier'].id}/", {'name':'HACK'}, format='json')
    r2=c.delete(f"/api/v1/suppliers/{b['supplier'].id}/")
    assert r1.status_code in (403,404)
    assert r2.status_code in (403,404,405)
    b['supplier'].refresh_from_db(); assert b['supplier'].name != 'HACK'


@pytest.mark.django_db
def test_cross_company_patch_delete_expense_category():
    a=setup('A','ec2a'); b=setup('B','ec2b')
    c=auth_client(a['company'],'ec2_att')
    r1=c.patch(f"/api/v1/expense-categories/{b['expense_category'].id}/", {'name':'HACK'}, format='json')
    r2=c.delete(f"/api/v1/expense-categories/{b['expense_category'].id}/")
    assert r1.status_code in (403,404)
    assert r2.status_code in (403,404,405)
    b['expense_category'].refresh_from_db(); assert b['expense_category'].name != 'HACK'


@pytest.mark.django_db
def test_cross_company_patch_delete_terminal_and_register():
    a=setup('A','tr2a'); b=setup('B','tr2b')
    c=auth_client(a['company'],'tr2_att')
    r1=c.patch(f"/api/v1/terminals/{b['terminal'].id}/", {'name':'HACK'}, format='json')
    r2=c.delete(f"/api/v1/terminals/{b['terminal'].id}/")
    r3=c.patch(f"/api/v1/cash-registers/{b['register'].id}/", {'name':'HACK'}, format='json')
    r4=c.delete(f"/api/v1/cash-registers/{b['register'].id}/")
    assert r1.status_code in (403,404)
    assert r2.status_code in (403,404,405)
    assert r3.status_code in (403,404)
    assert r4.status_code in (403,404,405)
    b['terminal'].refresh_from_db(); b['register'].refresh_from_db()
    assert b['terminal'].name != 'HACK'
    assert b['register'].name != 'HACK'


@pytest.mark.django_db
def test_cross_company_goods_receipt_detail_blocked():
    a=setup('A','gr2a'); b=setup('B','gr2b')
    # create receipt in B via service-free direct minimal object? easier use create
    from apps.purchases.models import GoodsReceipt
    gr = GoodsReceipt.objects.create(company=b['company'], branch=b['branch'], supplier=b['supplier'], purchase_order=b['po'], received_by=b['user'])
    c=auth_client(a['company'],'gr2_att')
    r=c.get(f"/api/v1/goods-receipts/{gr.id}/")
    assert r.status_code in (403,404)


@pytest.mark.django_db
def test_cross_company_supplier_payment_void_blocked():
    a=setup('A','sp2a'); b=setup('B','sp2b')
    # create payable + payment in B
    payable = SupplierPayable.objects.create(company=b['company'], supplier=b['supplier'], total_amount=Decimal('10.00'), status='OPEN', source_type='MANUAL', source_id='x')
    from apps.purchases.models import SupplierPayableEntry
    SupplierPayableEntry.objects.create(payable=payable, company=b['company'], entry_type='DEBIT', amount=Decimal('10.00'), reference_type='MANUAL', reference_id='x')
    pay = SupplierPayment.objects.create(company=b['company'], branch=b['branch'], supplier=b['supplier'], amount=Decimal('5.00'), method='CASH', status='POSTED', created_by=b['user'], idempotency_key='p1')
    c=auth_client(a['company'],'sp2_att')
    r=c.post(f"/api/v1/supplier-payments/{pay.id}/void/", {}, format='json')
    assert r.status_code in (403,404)
    pay.refresh_from_db(); assert pay.status == 'POSTED'
