import pytest
from rest_framework.test import APIClient
from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership


@pytest.mark.django_db
def test_cashier_cannot_create_branch_but_admin_can():
    company = Company.objects.create(name="A")
    cashier = User.objects.create_user(username="cash", password="pass12345")
    admin = User.objects.create_user(username="admin", password="pass12345")
    Membership.objects.create(user=cashier, company=company, role=Membership.ROLE_CASHIER)
    Membership.objects.create(user=admin, company=company, role=Membership.ROLE_ADMIN)

    client = APIClient()
    client.force_authenticate(user=cashier)
    denied = client.post('/api/v1/branches/', {'company': str(company.id), 'code': 'S1', 'name': 'S1'}, format='json')
    assert denied.status_code == 403

    client.force_authenticate(user=admin)
    ok = client.post('/api/v1/branches/', {'company': str(company.id), 'code': 'S1', 'name': 'S1'}, format='json')
    assert ok.status_code == 201


@pytest.mark.django_db
def test_user_cannot_update_other_company():
    c1 = Company.objects.create(name='A')
    c2 = Company.objects.create(name='B')
    u = User.objects.create_user(username='u', password='pass12345')
    Membership.objects.create(user=u, company=c1, role=Membership.ROLE_OWNER)

    client = APIClient()
    client.force_authenticate(user=u)
    res = client.patch(f'/api/v1/companies/{c2.id}/', {'name': 'Hacked'}, format='json')
    # queryset scoping should make it 404 (not found) rather than leak existence
    assert res.status_code == 404
    c2.refresh_from_db()
    assert c2.name == 'B'
