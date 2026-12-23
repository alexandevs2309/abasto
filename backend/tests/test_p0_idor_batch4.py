import pytest
from decimal import Decimal
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Category, Product
from apps.customers.models import Customer
from apps.cash.models import Terminal, CashRegister, CashSession
from apps.sales.models import Sale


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
    return dict(company=co, branch=br, user=u, category=cat, product=p, customer=cust, session=s, terminal=t)


def auth_client(company, username):
    u = User.objects.create_user(username=username, password='pass12345')
    Membership.objects.create(user=u, company=company, role=Membership.ROLE_ADMIN, is_active=True)
    c = APIClient(); c.force_authenticate(user=u)
    return c


@pytest.mark.django_db
def test_cross_company_sale_detail_void_return_blocked():
    a=setup('A','b4a'); b=setup('B','b4b')
    # create sale in B
    cb = APIClient(); cb.force_authenticate(user=b['user'])
    res = cb.post('/api/v1/sales/confirm/', {
        'company': str(b['company'].id), 'branch': str(b['branch'].id), 'terminal': str(b['terminal'].id),
        'cash_session': str(b['session'].id), 'idempotency_key': 'b4-sale',
        'lines': [{'product': str(b['product'].id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '10.00'}],
    }, format='json')
    assert res.status_code == 201
    sale_id = res.json()['id']

    c = auth_client(a['company'], 'b4_att')
    r1 = c.get(f'/api/v1/sales/{sale_id}/')
    r2 = c.post(f'/api/v1/sales/{sale_id}/void/', {'reason': 'x'}, format='json')
    r3 = c.post(f'/api/v1/sales/{sale_id}/returns/', {'reason': 'x', 'items':[{'product': str(b['product'].id), 'quantity': '1'}]}, format='json')
    assert r1.status_code in (403,404)
    assert r2.status_code in (403,404)
    assert r3.status_code in (400,403,404)  # 400 possible from validation, but must not succeed
    sale = Sale.objects.get(id=sale_id)
    assert sale.status == 'CONFIRMED'


@pytest.mark.django_db
def test_cross_company_delete_customer_product_category_blocked():
    a=setup('A','b4c'); b=setup('B','b4d')
    c = auth_client(a['company'], 'b4_att2')
    for url,obj in [
        (f"/api/v1/customers/{b['customer'].id}/", b['customer']),
        (f"/api/v1/products/{b['product'].id}/", b['product']),
        (f"/api/v1/categories/{b['category'].id}/", b['category']),
    ]:
        r=c.delete(url)
        assert r.status_code in (403,404,405), url
        # object still exists
        obj.__class__.objects.get(id=obj.id)
