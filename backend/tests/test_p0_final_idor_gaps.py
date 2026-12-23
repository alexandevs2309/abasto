import pytest
from decimal import Decimal
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Category, Product
from apps.customers.models import Customer
from apps.cash.models import Terminal, CashRegister, CashSession
from apps.purchases.models import Supplier, PurchaseOrder
from apps.expenses.models import ExpenseCategory, Expense
from apps.sync.models import Device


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
    return dict(company=co, branch=br, user=u, terminal=t, register=r, session=s, product=p, customer=cust, supplier=sup, expense_category=ec, expense=exp)


@pytest.mark.django_db
def test_revoked_membership_cannot_access_company():
    a = setup('A','ra')
    u = User.objects.create_user(username='revoked1', password='pass12345')
    Membership.objects.create(user=u, company=a['company'], role=Membership.ROLE_ADMIN, is_active=False)
    c = APIClient(); c.force_authenticate(user=u)
    res = c.get('/api/v1/products/')
    assert res.status_code == 200
    items = res.json().get('results', res.json())
    assert len(items) == 0


@pytest.mark.django_db
def test_user_without_membership_cannot_create_or_read_company_data():
    a = setup('A','na')
    u = User.objects.create_user(username='nomem1', password='pass12345')
    c = APIClient(); c.force_authenticate(user=u)
    # read
    res = c.get(f'/api/v1/products/?company={a["company"].id}')
    assert res.status_code == 200
    items = res.json().get('results', res.json())
    assert len(items) == 0
    # create
    res2 = c.post('/api/v1/expenses/', {
        'company': str(a['company'].id), 'branch': str(a['branch'].id),
        'description': 'x', 'amount': '10.00', 'payment_method': 'CASH',
        'idempotency_key': 'nomem-exp',
    }, format='json')
    assert res2.status_code in (400,403,404)
    assert Expense.objects.filter(company=a['company'], description='x').count() == 0


@pytest.mark.django_db
def test_cannot_delete_other_company_expense():
    a = setup('A','da'); b = setup('B','db')
    attacker = User.objects.create_user(username='da_att', password='pass12345')
    Membership.objects.create(user=attacker, company=a['company'], role=Membership.ROLE_ADMIN, is_active=True)
    c = APIClient(); c.force_authenticate(user=attacker)
    # expenses viewset doesn't allow delete method; ensure not possible
    res = c.delete(f'/api/v1/expenses/{b["expense"].id}/')
    assert res.status_code in (403,404,405)
    assert Expense.objects.filter(id=b['expense'].id).exists()


@pytest.mark.django_db
def test_cannot_patch_other_company_expense():
    a = setup('A','ea'); b = setup('B','eb')
    attacker = User.objects.create_user(username='ea_att', password='pass12345')
    Membership.objects.create(user=attacker, company=a['company'], role=Membership.ROLE_ADMIN, is_active=True)
    c = APIClient(); c.force_authenticate(user=attacker)
    res = c.patch(f'/api/v1/expenses/{b["expense"].id}/', {'description':'HACK'}, format='json')
    assert res.status_code in (403,404,405)
    b['expense'].refresh_from_db()
    assert b['expense'].description != 'HACK'


@pytest.mark.django_db
def test_cannot_update_or_delete_other_company_membership():
    a = setup('A','ma'); b = setup('B','mb')
    attacker = User.objects.create_user(username='ma_att', password='pass12345')
    Membership.objects.create(user=attacker, company=a['company'], role=Membership.ROLE_OWNER, is_active=True)
    victim = User.objects.create_user(username='mb_victim', password='pass12345')
    bmem = Membership.objects.create(user=victim, company=b['company'], role=Membership.ROLE_CASHIER, is_active=True)
    c = APIClient(); c.force_authenticate(user=attacker)

    r1 = c.patch(f'/api/v1/memberships/{bmem.id}/', {'role':'owner'}, format='json')
    assert r1.status_code in (403,404)
    bmem.refresh_from_db()
    assert bmem.role == Membership.ROLE_CASHIER

    r2 = c.delete(f'/api/v1/memberships/{bmem.id}/')
    assert r2.status_code in (403,404)
    assert Membership.objects.filter(id=bmem.id).exists()


@pytest.mark.django_db
def test_cannot_create_supplier_payment_cross_company():
    a = setup('A','spa'); b = setup('B','spb')
    attacker = User.objects.create_user(username='spa_att', password='pass12345')
    Membership.objects.create(user=attacker, company=a['company'], role=Membership.ROLE_ADMIN, is_active=True)
    c = APIClient(); c.force_authenticate(user=attacker)
    res = c.post('/api/v1/supplier-payments/', {
        'company': str(b['company'].id),
        'branch': str(b['branch'].id),
        'supplier': str(b['supplier'].id),
        'amount': '10.00',
        'method': 'CASH',
        'idempotency_key': 'xpay1',
        'cash_session': str(b['session'].id),
    }, format='json')
    assert res.status_code in (400,403,404)


@pytest.mark.django_db
def test_sync_revoked_membership_and_no_membership_blocked():
    a = setup('A','sya'); b = setup('B','syb')
    no_mem = User.objects.create_user(username='sync_nomem', password='pass12345')
    revoked = User.objects.create_user(username='sync_revoked', password='pass12345')
    Membership.objects.create(user=revoked, company=a['company'], role=Membership.ROLE_ADMIN, is_active=False)

    # no membership
    c1 = APIClient(); c1.force_authenticate(user=no_mem)
    r1 = c1.post('/api/v1/sync/push/', {'company': str(a['company'].id), 'device_id': 'dev-x', 'events':[{'event_type':'x','entity_type':'X','entity_id':'1','idempotency_key':'k1','payload':{}}]}, format='json')
    assert r1.status_code in (403,404)
    r2 = c1.get(f'/api/v1/sync/pull/?company={a["company"].id}')
    assert r2.status_code in (403,404)

    # revoked membership
    c2 = APIClient(); c2.force_authenticate(user=revoked)
    r3 = c2.post('/api/v1/sync/push/', {'company': str(a['company'].id), 'device_id': 'dev-x', 'events':[{'event_type':'x','entity_type':'X','entity_id':'1','idempotency_key':'k2','payload':{}}]}, format='json')
    assert r3.status_code in (403,404)
    r4 = c2.get(f'/api/v1/sync/pull/?company={a["company"].id}')
    assert r4.status_code in (403,404)
