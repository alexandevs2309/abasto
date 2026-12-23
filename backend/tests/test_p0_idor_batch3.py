import pytest
from decimal import Decimal
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Category, Product
from apps.customers.models import Customer
from apps.cash.models import Terminal, CashRegister, CashSession
from apps.purchases.models import Supplier, SupplierPayable, SupplierPayableEntry, SupplierPayment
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
    payable = SupplierPayable.objects.create(company=co, supplier=sup, total_amount=Decimal('10.00'), status='OPEN', source_type='MANUAL', source_id='x')
    SupplierPayableEntry.objects.create(payable=payable, company=co, entry_type='DEBIT', amount=Decimal('10.00'), reference_type='MANUAL', reference_id='x')
    pay = SupplierPayment.objects.create(company=co, branch=br, supplier=sup, amount=Decimal('5.00'), method='CASH', status='POSTED', created_by=u, idempotency_key=f'{prefix}-p1')
    return dict(company=co, branch=br, user=u, category=cat, product=p, customer=cust, supplier=sup, expense_category=ec, expense=exp, payment=pay)


def auth_client(company, username):
    u = User.objects.create_user(username=username, password='pass12345')
    Membership.objects.create(user=u, company=company, role=Membership.ROLE_ADMIN, is_active=True)
    c = APIClient(); c.force_authenticate(user=u)
    return c, u


@pytest.mark.django_db
def test_cross_company_patch_delete_category_and_product():
    a=setup('A','b3a'); b=setup('B','b3b')
    c,_=auth_client(a['company'],'b3_att')
    for url,obj,field in [
        (f"/api/v1/categories/{b['category'].id}/", b['category'], 'name'),
        (f"/api/v1/products/{b['product'].id}/", b['product'], 'name'),
        (f"/api/v1/customers/{b['customer'].id}/", b['customer'], 'name'),
        (f"/api/v1/branches/{b['branch'].id}/", b['branch'], 'name'),
    ]:
        r1=c.patch(url, {field:'HACK'}, format='json')
        r2=c.delete(url)
        assert r1.status_code in (403,404), url
        assert r2.status_code in (403,404,405), url
        obj.refresh_from_db(); assert getattr(obj,field) != 'HACK'


@pytest.mark.django_db
def test_cross_company_supplier_payment_detail_blocked():
    a=setup('A','p3a'); b=setup('B','p3b')
    c,_=auth_client(a['company'],'p3_att')
    r=c.get(f"/api/v1/supplier-payments/{b['payment'].id}/")
    assert r.status_code in (403,404)


@pytest.mark.django_db
def test_cross_company_expense_detail_blocked():
    a=setup('A','e3a'); b=setup('B','e3b')
    c,_=auth_client(a['company'],'e3_att')
    r=c.get(f"/api/v1/expenses/{b['expense'].id}/")
    assert r.status_code in (403,404)


@pytest.mark.django_db
def test_admin_cannot_escalate_own_membership_to_owner():
    co=Company.objects.create(name='X')
    u=User.objects.create_user(username='esc1', password='pass12345')
    m=Membership.objects.create(user=u, company=co, role=Membership.ROLE_ADMIN, is_active=True)
    c=APIClient(); c.force_authenticate(user=u)
    r=c.patch(f"/api/v1/memberships/{m.id}/", {'role':'owner'}, format='json')
    # either forbidden or ignored; must not become owner unless allowed by rules
    m.refresh_from_db()
    assert not (r.status_code in (200,202) and m.role == Membership.ROLE_OWNER)
