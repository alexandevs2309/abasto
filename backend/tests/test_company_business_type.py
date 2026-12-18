import pytest
from rest_framework.test import APIClient
from apps.identity.models import User, Membership
from apps.tenancy.models import Company


@pytest.mark.django_db
def test_company_create_requires_business_type():
    user = User.objects.create_user(username='u1', password='pass12345')
    client = APIClient(); client.force_authenticate(user=user)
    res = client.post('/api/v1/companies/', {'name': 'Negocio'}, format='json')
    assert res.status_code == 400
    assert 'business_type' in res.json()


@pytest.mark.django_db
def test_company_create_rejects_invalid_business_type():
    user = User.objects.create_user(username='u2', password='pass12345')
    client = APIClient(); client.force_authenticate(user=user)
    res = client.post('/api/v1/companies/', {'name': 'Negocio', 'business_type': 'bodega'}, format='json')
    assert res.status_code == 400


@pytest.mark.django_db
@pytest.mark.parametrize('bt', ['colmado', 'minimarket', 'supermarket'])
def test_company_create_accepts_valid_business_types(bt):
    user = User.objects.create_user(username=f'u_{bt}', password='pass12345')
    client = APIClient(); client.force_authenticate(user=user)
    res = client.post('/api/v1/companies/', {'name': f'Negocio {bt}', 'business_type': bt}, format='json')
    assert res.status_code == 201
    assert res.json()['business_type'] == bt


@pytest.mark.django_db
def test_legacy_company_without_business_type_remains_readable():
    # legacy company created directly in DB (no business_type)
    company = Company.objects.create(name='Legacy')
    user = User.objects.create_user(username='u3', password='pass12345')
    Membership.objects.create(user=user, company=company, role='owner', is_active=True)
    client = APIClient(); client.force_authenticate(user=user)
    res = client.get(f'/api/v1/companies/{company.id}/')
    assert res.status_code == 200
    assert res.json()['business_type'] == ''


@pytest.mark.django_db
def test_company_update_can_set_business_type_for_legacy():
    company = Company.objects.create(name='Legacy2')
    user = User.objects.create_user(username='u4', password='pass12345')
    Membership.objects.create(user=user, company=company, role='owner', is_active=True)
    client = APIClient(); client.force_authenticate(user=user)
    res = client.patch(f'/api/v1/companies/{company.id}/', {'business_type': 'minimarket'}, format='json')
    assert res.status_code == 200
    assert res.json()['business_type'] == 'minimarket'
