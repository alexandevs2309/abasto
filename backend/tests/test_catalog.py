import pytest
from rest_framework.test import APIClient
from apps.tenancy.models import Company
from apps.identity.models import User, Membership
from apps.catalog.models import Category, Product
from decimal import Decimal


@pytest.mark.django_db
def test_products_scoped_by_tenant():
    c1 = Company.objects.create(name='A')
    c2 = Company.objects.create(name='B')
    u = User.objects.create_user(username='u', password='pass12345')
    Membership.objects.create(user=u, company=c1, role=Membership.ROLE_ADMIN)
    cat = Category.objects.create(company=c1, name='Bebidas')
    Product.objects.create(company=c1, category=cat, sku='COCA1', barcode='123', name='Coca Cola', price=Decimal('50.00'))
    Product.objects.create(company=c2, sku='SEC1', name='Secreto', price=Decimal('99.00'))

    client = APIClient()
    client.force_authenticate(user=u)
    res = client.get('/api/v1/products/')
    assert res.status_code == 200
    data = res.json()
    items = data['results'] if isinstance(data, dict) and 'results' in data else data
    names = {p['name'] for p in items}
    assert 'Coca Cola' in names
    assert 'Secreto' not in names
