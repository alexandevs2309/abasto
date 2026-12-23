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
from apps.purchases.models import Supplier, PurchaseOrder
from apps.expenses.models import ExpenseCategory, Expense


def auth(company, username, role=Membership.ROLE_ADMIN):
    u = User.objects.create_user(username=username, password='pass12345')
    Membership.objects.create(user=u, company=company, role=role, is_active=True)
    c = APIClient(); c.force_authenticate(user=u)
    return c, u


def setup_company(name, prefix):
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
    return dict(company=co, branch=br, user=u, terminal=t, register=r, session=s, product=p, customer=cust, supplier=sup, expense_category=ec)


@pytest.mark.django_db
def test_cannot_create_sale_for_other_company_resources():
    a = setup_company('A', 'a')
    b = setup_company('B', 'b')
    client, _ = auth(a['company'], 'attacker1')
    # attacker tries to sell using B company/branch/terminal/session/product
    payload = {
        'company': str(b['company'].id),
        'branch': str(b['branch'].id),
        'terminal': str(b['terminal'].id),
        'cash_session': str(b['session'].id),
        'idempotency_key': 'x-company-sale',
        'lines': [{'product': str(b['product'].id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '10.00'}],
    }
    res = client.post('/api/v1/sales/confirm/', payload, format='json')
    assert res.status_code in (400, 403, 404)
    assert Sale.objects.filter(company=b['company']).count() == 0
    b['product'].refresh_from_db()
    assert Decimal(b['product'].stock_qty) == Decimal('10.000')


@pytest.mark.django_db
def test_cannot_create_sale_mixing_companies():
    a = setup_company('A', 'a2')
    b = setup_company('B', 'b2')
    client, _ = auth(a['company'], 'attacker2')
    # company A but branch/terminal/session/product from B
    payload = {
        'company': str(a['company'].id),
        'branch': str(b['branch'].id),
        'terminal': str(b['terminal'].id),
        'cash_session': str(b['session'].id),
        'idempotency_key': 'mix-sale',
        'lines': [{'product': str(b['product'].id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '10.00'}],
    }
    res = client.post('/api/v1/sales/confirm/', payload, format='json')
    assert res.status_code in (400, 403, 404)
    assert Sale.objects.filter(company=a['company']).count() == 0
    assert Sale.objects.filter(company=b['company']).count() == 0
    b['product'].refresh_from_db()
    assert Decimal(b['product'].stock_qty) == Decimal('10.000')


@pytest.mark.django_db
def test_cannot_open_cash_session_for_other_company_register():
    a = setup_company('A', 'a3')
    b = setup_company('B', 'b3')
    client, _ = auth(a['company'], 'attacker3')
    res = client.post('/api/v1/cash-sessions/open/', {'cash_register': str(b['register'].id), 'opening_amount': '100.00'}, format='json')
    assert res.status_code in (400, 403, 404)
    assert CashSession.objects.filter(company=b['company']).count() == 1  # only original


@pytest.mark.django_db
def test_cannot_add_movement_to_other_company_session():
    a = setup_company('A', 'a4')
    b = setup_company('B', 'b4')
    client, _ = auth(a['company'], 'attacker4')
    res = client.post('/api/v1/cash-movements/', {
        'cash_session': str(b['session'].id),
        'movement_type': 'IN',
        'amount': '50.00',
        'reason': 'steal'
    }, format='json')
    assert res.status_code in (400, 403, 404)


@pytest.mark.django_db
def test_cannot_create_inventory_movement_for_other_company_product():
    a = setup_company('A', 'a5')
    b = setup_company('B', 'b5')
    client, _ = auth(a['company'], 'attacker5')
    res = client.post('/api/v1/inventory-movements/', {
        'company': str(b['company'].id),
        'branch': str(b['branch'].id),
        'product': str(b['product'].id),
        'movement_type': 'IN',
        'quantity': '5.000',
        'reason': 'hack'
    }, format='json')
    assert res.status_code in (400, 403, 404)
    b['product'].refresh_from_db()
    assert Decimal(b['product'].stock_qty) == Decimal('10.000')


@pytest.mark.django_db
def test_cannot_create_expense_for_other_company():
    a = setup_company('A', 'a6')
    b = setup_company('B', 'b6')
    client, _ = auth(a['company'], 'attacker6')
    res = client.post('/api/v1/expenses/', {
        'company': str(b['company'].id),
        'branch': str(b['branch'].id),
        'category': str(b['expense_category'].id),
        'description': 'x',
        'amount': '100.00',
        'payment_method': 'CASH',
        'cash_session': str(b['session'].id),
    }, format='json')
    assert res.status_code in (400, 403, 404)
    assert Expense.objects.filter(company=b['company']).count() == 0


@pytest.mark.django_db
def test_cannot_create_purchase_for_other_company_supplier():
    a = setup_company('A', 'a7')
    b = setup_company('B', 'b7')
    client, _ = auth(a['company'], 'attacker7')
    res = client.post('/api/v1/purchase-orders/', {
        'company': str(b['company'].id),
        'branch': str(b['branch'].id),
        'supplier': str(b['supplier'].id),
        'status': 'DRAFT',
        'lines': []
    }, format='json')
    assert res.status_code in (400, 403, 404)
    assert PurchaseOrder.objects.filter(company=b['company']).count() == 0


@pytest.mark.django_db
def test_cannot_read_other_company_detail_records():
    a = setup_company('A', 'a8')
    b = setup_company('B', 'b8')
    client, _ = auth(a['company'], 'attacker8')
    # try GET detail endpoints
    for url in [
        f'/api/v1/customers/{b["customer"].id}/',
        f'/api/v1/products/{b["product"].id}/',
        f'/api/v1/suppliers/{b["supplier"].id}/',
        f'/api/v1/cash-sessions/{b["session"].id}/',
    ]:
        res = client.get(url)
        assert res.status_code in (403, 404), url

@pytest.mark.django_db
def test_cannot_void_or_return_other_company_sale():
    a = setup_company('A', 'a9')
    b = setup_company('B', 'b9')
    # create legit sale in B
    client_b = APIClient(); client_b.force_authenticate(user=b['user'])
    res = client_b.post('/api/v1/sales/confirm/', {
        'company': str(b['company'].id), 'branch': str(b['branch'].id), 'terminal': str(b['terminal'].id),
        'cash_session': str(b['session'].id), 'idempotency_key': 'b-sale-1',
        'lines': [{'product': str(b['product'].id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '10.00'}],
    }, format='json')
    assert res.status_code == 201
    sale_id = res.json()['id']

    client_a, _ = auth(a['company'], 'attacker9')
    r1 = client_a.post(f'/api/v1/sales/{sale_id}/void/', {'reason': 'x'}, format='json')
    assert r1.status_code in (403, 404)
    sale = Sale.objects.get(id=sale_id)
    assert sale.status == 'CONFIRMED'
