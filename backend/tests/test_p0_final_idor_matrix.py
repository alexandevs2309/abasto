import pytest
from decimal import Decimal
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Category, Product
from apps.customers.models import Customer
from apps.cash.models import Terminal, CashRegister, CashSession
from apps.inventory.models import InventoryMovement
from apps.sales.models import Sale
from apps.purchases.models import Supplier, PurchaseOrder, GoodsReceipt, SupplierPayment, SupplierPayable
from apps.expenses.models import ExpenseCategory, Expense


def auth(company, username, role=Membership.ROLE_ADMIN, branch=None):
    u = User.objects.create_user(username=username, password='pass12345')
    Membership.objects.create(user=u, company=company, role=role, is_active=True, branch=branch)
    c = APIClient(); c.force_authenticate(user=u)
    return c, u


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
    return dict(company=co, branch=br, user=u, terminal=t, register=r, session=s, product=p, customer=cust, supplier=sup, expense_category=ec, category=cat)


@pytest.mark.django_db
def test_cannot_create_terminal_in_other_company():
    a = setup('A','ta'); b = setup('B','tb')
    c,_ = auth(a['company'],'ta_att')
    res = c.post('/api/v1/terminals/', {'company': str(b['company'].id), 'branch': str(b['branch'].id), 'code':'X','name':'X','is_active':True}, format='json')
    assert res.status_code in (400,403,404)
    assert Terminal.objects.filter(company=b['company'], code='X').count() == 0


@pytest.mark.django_db
def test_cannot_create_cash_register_in_other_company():
    a = setup('A','ra'); b = setup('B','rb')
    c,_ = auth(a['company'],'ra_att')
    res = c.post('/api/v1/cash-registers/', {'company': str(b['company'].id), 'branch': str(b['branch'].id), 'terminal': str(b['terminal'].id), 'name':'X'}, format='json')
    assert res.status_code in (400,403,404)
    assert CashRegister.objects.filter(company=b['company'], name='X').count() == 0


@pytest.mark.django_db
def test_cannot_patch_other_company_product():
    a = setup('A','pa'); b = setup('B','pb')
    c,_ = auth(a['company'],'pa_att')
    res = c.patch(f'/api/v1/products/{b["product"].id}/', {'name':'HACK'}, format='json')
    assert res.status_code in (403,404)
    b['product'].refresh_from_db()
    assert b['product'].name != 'HACK'


@pytest.mark.django_db
def test_cannot_patch_other_company_customer():
    a = setup('A','ca'); b = setup('B','cb')
    c,_ = auth(a['company'],'ca_att')
    res = c.patch(f'/api/v1/customers/{b["customer"].id}/', {'name':'HACK'}, format='json')
    assert res.status_code in (403,404)
    b['customer'].refresh_from_db()
    assert b['customer'].name != 'HACK'


@pytest.mark.django_db
def test_cannot_create_membership_in_other_company():
    a = setup('A','ma'); b = setup('B','mb')
    c,_ = auth(a['company'],'ma_att')
    victim = User.objects.create_user(username='victim1', password='pass12345')
    res = c.post('/api/v1/memberships/', {'user': str(victim.id), 'company': str(b['company'].id), 'role':'admin','is_active':True}, format='json')
    assert res.status_code in (400,403,404)
    assert not Membership.objects.filter(user=victim, company=b['company']).exists()


@pytest.mark.django_db
def test_cannot_create_category_in_other_company():
    a = setup('A','cata'); b = setup('B','catb')
    c,_ = auth(a['company'],'cata_att')
    res = c.post('/api/v1/categories/', {'company': str(b['company'].id), 'name':'HACK'}, format='json')
    assert res.status_code in (400,403,404)
    assert not Category.objects.filter(company=b['company'], name='HACK').exists()


@pytest.mark.django_db
def test_cannot_create_supplier_in_other_company():
    a = setup('A','sa'); b = setup('B','sb')
    c,_ = auth(a['company'],'sa_att')
    res = c.post('/api/v1/suppliers/', {'company': str(b['company'].id), 'name':'HACK'}, format='json')
    assert res.status_code in (400,403,404)
    assert not Supplier.objects.filter(company=b['company'], name='HACK').exists()


@pytest.mark.django_db
def test_cannot_use_other_company_branch_in_own_membership():
    a = setup('A','mba'); b = setup('B','mbb')
    c,_ = auth(a['company'],'mba_att')
    victim = User.objects.create_user(username='victim2', password='pass12345')
    res = c.post('/api/v1/memberships/', {
        'user': str(victim.id), 'company': str(a['company'].id), 'branch': str(b['branch'].id), 'role':'cashier','is_active':True
    }, format='json')
    assert res.status_code in (400,403,404)
    assert not Membership.objects.filter(user=victim, company=a['company'], branch=b['branch']).exists()


@pytest.mark.django_db
def test_header_company_mismatch_does_not_expose_other_company_data():
    a = setup('A','ha'); b = setup('B','hb')
    c,_ = auth(a['company'],'ha_att')
    # attacker belongs to A, sends header for B
    res = c.get('/api/v1/products/', HTTP_X_COMPANY_ID=str(b['company'].id))
    assert res.status_code == 200
    data = res.json()
    items = data['results'] if isinstance(data, dict) and 'results' in data else data
    ids = {str(x['id']) for x in items}
    assert str(b['product'].id) not in ids
    # should not leak B's data; may return A's or empty depending on scoping
    assert str(a['product'].id) in ids or len(ids) == 0


@pytest.mark.django_db
def test_cannot_receive_other_company_purchase_order():
    a = setup('A','ga'); b = setup('B','gb')
    po = PurchaseOrder.objects.create(company=b['company'], branch=b['branch'], supplier=b['supplier'], created_by=b['user'], status='CONFIRMED')
    c,_ = auth(a['company'],'ga_att')
    res = c.post(f'/api/v1/purchase-orders/{po.id}/receive/', {
        'idempotency_key': 'xrecv1',
        'lines': [],
        'notes': ''
    }, format='json')
    assert res.status_code in (400,403,404)
    assert GoodsReceipt.objects.filter(company=b['company']).count() == 0
