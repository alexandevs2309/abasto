import pytest
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from apps.tenancy.models import Company, Branch
from apps.identity.models import Membership
from apps.catalog.models import Category, Product

User = get_user_model()


def setup_basic():
    owner = User.objects.create_user(username='rb_owner', password='x')
    cashier = User.objects.create_user(username='rb_cashier', password='x')
    company = Company.objects.create(name='RB Co')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER, is_active=True)
    Membership.objects.create(user=cashier, company=company, role=Membership.ROLE_CASHIER, is_active=True)
    return owner, cashier, company


@pytest.mark.django_db
def test_cashier_cannot_manage_products_but_can_read():
    owner, cashier, company = setup_basic()
    cat = Category.objects.create(company=company, name='Cat')
    p = Product.objects.create(company=company, category=cat, sku='RB1', barcode='RB1', name='P', cost='1.00', price='2.00', tax_rate='0.00', stock_qty='0.000', is_active=True)

    c = APIClient()
    c.force_authenticate(user=cashier)
    # read allowed
    r = c.get(f'/api/v1/products/?company={company.id}')
    assert r.status_code == 200
    # create denied
    r = c.post('/api/v1/products/', {'company': str(company.id), 'category': str(cat.id), 'sku':'RB2','barcode':'RB2','name':'X','cost':'1.00','price':'2.00','tax_rate':'0.00','is_active':True}, format='json')
    assert r.status_code == 403
    # delete denied
    r = c.delete(f'/api/v1/products/{p.id}/')
    assert r.status_code == 403


@pytest.mark.django_db
def test_cashier_cannot_manage_branches():
    owner, cashier, company = setup_basic()
    c = APIClient()
    c.force_authenticate(user=cashier)
    r = c.post('/api/v1/branches/', {'company': str(company.id), 'name':'B1','code':'B1'}, format='json')
    assert r.status_code == 403


@pytest.mark.django_db
def test_owner_can_manage_branches():
    owner, cashier, company = setup_basic()
    c = APIClient()
    c.force_authenticate(user=owner)
    r = c.post('/api/v1/branches/', {'company': str(company.id), 'name':'B1','code':'B1'}, format='json')
    assert r.status_code == 201
