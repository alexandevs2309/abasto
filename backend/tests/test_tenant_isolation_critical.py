import pytest
from decimal import Decimal
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Category, Product
from apps.customers.models import Customer
from apps.sales.models import Sale
from apps.cash.models import Terminal, CashRegister, CashSession
from apps.inventory.models import InventoryMovement
from apps.purchases.models import Supplier, PurchaseOrder
from apps.expenses.models import ExpenseCategory, Expense


def _client_for(company, role=Membership.ROLE_ADMIN, username='u'):
    u = User.objects.create_user(username=username, password='pass12345')
    Membership.objects.create(user=u, company=company, role=role, is_active=True)
    c = APIClient()
    c.force_authenticate(user=u)
    return c, u


def _ids(resp):
    assert resp.status_code == 200
    data = resp.json()
    items = data['results'] if isinstance(data, dict) and 'results' in data else data
    return {str(item['id']) for item in items}


@pytest.mark.django_db
def test_products_categories_customers_isolated_by_company():
    c1 = Company.objects.create(name='A')
    c2 = Company.objects.create(name='B')
    cat1 = Category.objects.create(company=c1, name='Cat A')
    cat2 = Category.objects.create(company=c2, name='Cat B')
    p1 = Product.objects.create(company=c1, category=cat1, sku='A1', name='PA', price=Decimal('1.00'))
    p2 = Product.objects.create(company=c2, category=cat2, sku='B1', name='PB', price=Decimal('1.00'))
    cust1 = Customer.objects.create(company=c1, name='CA')
    cust2 = Customer.objects.create(company=c2, name='CB')

    client, _ = _client_for(c1, username='u_cat')

    assert str(cat1.id) in _ids(client.get('/api/v1/categories/'))
    assert str(cat2.id) not in _ids(client.get('/api/v1/categories/'))

    assert str(p1.id) in _ids(client.get('/api/v1/products/'))
    assert str(p2.id) not in _ids(client.get('/api/v1/products/'))

    assert str(cust1.id) in _ids(client.get('/api/v1/customers/'))
    assert str(cust2.id) not in _ids(client.get('/api/v1/customers/'))


@pytest.mark.django_db
def test_sales_inventory_cash_isolated_by_company():
    c1 = Company.objects.create(name='A')
    c2 = Company.objects.create(name='B')
    b1 = Branch.objects.create(company=c1, code='A1', name='A1')
    b2 = Branch.objects.create(company=c2, code='B1', name='B1')
    u1 = User.objects.create_user(username='admin1', password='pass12345')
    u2 = User.objects.create_user(username='admin2', password='pass12345')
    Membership.objects.create(user=u1, company=c1, role=Membership.ROLE_ADMIN, is_active=True)
    Membership.objects.create(user=u2, company=c2, role=Membership.ROLE_ADMIN, is_active=True)

    t1 = Terminal.objects.create(company=c1, branch=b1, code='T1', name='T1')
    t2 = Terminal.objects.create(company=c2, branch=b2, code='T2', name='T2')
    r1 = CashRegister.objects.create(company=c1, branch=b1, terminal=t1, name='R1')
    r2 = CashRegister.objects.create(company=c2, branch=b2, terminal=t2, name='R2')
    s1 = CashSession.objects.create(company=c1, branch=b1, cash_register=r1, opened_by=u1, opening_amount=Decimal('0'))
    s2 = CashSession.objects.create(company=c2, branch=b2, cash_register=r2, opened_by=u2, opening_amount=Decimal('0'))

    cat1 = Category.objects.create(company=c1, name='Cat')
    cat2 = Category.objects.create(company=c2, name='Cat2')
    p1 = Product.objects.create(company=c1, category=cat1, sku='A1', name='PA', price=Decimal('1.00'))
    p2 = Product.objects.create(company=c2, category=cat2, sku='B1', name='PB', price=Decimal('1.00'))
    sale1 = Sale.objects.create(company=c1, branch=b1, terminal=t1, cash_session=s1, created_by=u1, status=Sale.STATUS_CONFIRMED, sale_number='S-1', idempotency_key='k1', subtotal=Decimal('1.00'), total=Decimal('1.00'))
    sale2 = Sale.objects.create(company=c2, branch=b2, terminal=t2, cash_session=s2, created_by=u2, status=Sale.STATUS_CONFIRMED, sale_number='S-2', idempotency_key='k2', subtotal=Decimal('1.00'), total=Decimal('1.00'))
    m1 = InventoryMovement.objects.create(company=c1, branch=b1, product=p1, movement_type=InventoryMovement.TYPE_IN, quantity=Decimal('1.000'), created_by=u1)
    m2 = InventoryMovement.objects.create(company=c2, branch=b2, product=p2, movement_type=InventoryMovement.TYPE_IN, quantity=Decimal('1.000'), created_by=u2)

    client = APIClient()
    client.force_authenticate(user=u1)

    assert str(s1.id) in _ids(client.get('/api/v1/cash-sessions/'))
    assert str(s2.id) not in _ids(client.get('/api/v1/cash-sessions/'))

    assert str(sale1.id) in _ids(client.get('/api/v1/sales/'))
    assert str(sale2.id) not in _ids(client.get('/api/v1/sales/'))

    mov_ids = _ids(client.get('/api/v1/inventory-movements/'))
    assert str(m1.id) in mov_ids
    assert str(m2.id) not in mov_ids


@pytest.mark.django_db
def test_suppliers_purchases_expenses_isolated_by_company():
    c1 = Company.objects.create(name='A')
    c2 = Company.objects.create(name='B')
    b1 = Branch.objects.create(company=c1, code='A1', name='A1')
    b2 = Branch.objects.create(company=c2, code='B1', name='B1')
    u1 = User.objects.create_user(username='admin1b', password='pass12345')
    u2 = User.objects.create_user(username='admin2b', password='pass12345')
    Membership.objects.create(user=u1, company=c1, role=Membership.ROLE_ADMIN, is_active=True)
    Membership.objects.create(user=u2, company=c2, role=Membership.ROLE_ADMIN, is_active=True)

    sup1 = Supplier.objects.create(company=c1, name='Sup A')
    sup2 = Supplier.objects.create(company=c2, name='Sup B')
    po1 = PurchaseOrder.objects.create(company=c1, branch=b1, supplier=sup1, created_by=u1)
    po2 = PurchaseOrder.objects.create(company=c2, branch=b2, supplier=sup2, created_by=u2)
    ec1 = ExpenseCategory.objects.create(company=c1, name='Luz')
    ec2 = ExpenseCategory.objects.create(company=c2, name='Luz')
    e1 = Expense.objects.create(company=c1, branch=b1, category=ec1, description='E1', amount=Decimal('10.00'), created_by=u1)
    e2 = Expense.objects.create(company=c2, branch=b2, category=ec2, description='E2', amount=Decimal('10.00'), created_by=u2)

    client = APIClient()
    client.force_authenticate(user=u1)

    assert str(sup1.id) in _ids(client.get('/api/v1/suppliers/'))
    assert str(sup2.id) not in _ids(client.get('/api/v1/suppliers/'))

    assert str(po1.id) in _ids(client.get('/api/v1/purchase-orders/'))
    assert str(po2.id) not in _ids(client.get('/api/v1/purchase-orders/'))

    assert str(e1.id) in _ids(client.get('/api/v1/expenses/'))
    assert str(e2.id) not in _ids(client.get('/api/v1/expenses/'))


@pytest.mark.django_db
def test_company_header_scopes_list_for_multi_company_user():
    c1 = Company.objects.create(name='A')
    c2 = Company.objects.create(name='B')
    Branch.objects.create(company=c1, code='A1', name='A1')
    Branch.objects.create(company=c2, code='B1', name='B1')
    u = User.objects.create_user(username='multi', password='pass12345')
    Membership.objects.create(user=u, company=c1, role=Membership.ROLE_ADMIN, is_active=True)
    Membership.objects.create(user=u, company=c2, role=Membership.ROLE_ADMIN, is_active=True)

    client = APIClient()
    client.force_authenticate(user=u)

    # without header, may see both (membership scope)
    resp_all = client.get('/api/v1/branches/')
    all_ids = _ids(resp_all)
    assert len(all_ids) == 2

    # with header, only active company
    resp = client.get('/api/v1/branches/', HTTP_X_COMPANY_ID=str(c1.id))
    ids = _ids(resp)
    assert len(ids) == 1
