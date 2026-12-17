import pytest
from rest_framework.test import APIClient
from apps.tenancy.models import Company
from apps.identity.models import User, Membership


@pytest.mark.django_db
def test_non_admin_cannot_create_membership():
    company = Company.objects.create(name='A')
    owner = User.objects.create_user(username='owner', password='pass12345')
    cashier = User.objects.create_user(username='cash', password='pass12345')
    other = User.objects.create_user(username='other', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    Membership.objects.create(user=cashier, company=company, role=Membership.ROLE_CASHIER)

    client = APIClient()
    client.force_authenticate(user=cashier)
    res = client.post('/api/v1/memberships/', {
        'user': str(other.id), 'company': str(company.id), 'role': 'cashier'
    }, format='json')
    assert res.status_code == 403


@pytest.mark.django_db
def test_cross_tenant_membership_delete_blocked_by_scoping():
    c1 = Company.objects.create(name='A')
    c2 = Company.objects.create(name='B')
    u1 = User.objects.create_user(username='u1', password='pass12345')
    u2 = User.objects.create_user(username='u2', password='pass12345')
    Membership.objects.create(user=u1, company=c1, role=Membership.ROLE_OWNER)
    m2 = Membership.objects.create(user=u2, company=c2, role=Membership.ROLE_CASHIER)

    client = APIClient()
    client.force_authenticate(user=u1)
    res = client.delete(f'/api/v1/memberships/{m2.id}/')
    assert res.status_code == 404
    assert Membership.objects.filter(id=m2.id).exists()
