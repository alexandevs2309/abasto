import pytest
from rest_framework.test import APIClient
from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership


def setup():
    co = Company.objects.create(name='R')
    br = Branch.objects.create(company=co, code='B1', name='B1')
    owner = User.objects.create_user(username='r_owner', password='pass12345')
    Membership.objects.create(user=owner, company=co, role=Membership.ROLE_OWNER, is_active=True)
    cashier = User.objects.create_user(username='r_cash', password='pass12345')
    Membership.objects.create(user=cashier, company=co, role=Membership.ROLE_CASHIER, is_active=True)
    return co, br, owner, cashier


@pytest.mark.django_db
def test_cashier_cannot_manage_memberships_or_users():
    co, br, owner, cashier = setup()
    c = APIClient(); c.force_authenticate(user=cashier)
    # cannot create membership
    new_u = User.objects.create_user(username='x1', password='pass12345')
    r = c.post('/api/v1/memberships/', {'user': str(new_u.id), 'company': str(co.id), 'role':'cashier','is_active':True}, format='json')
    assert r.status_code in (403,401)
    # cannot list users broadly? at least not create privileged
    r2 = c.post('/api/v1/users/', {'username':'bad','password':'pass12345','email':'a@a.com'}, format='json')
    assert r2.status_code in (403,401,405)

@pytest.mark.django_db
def test_cashier_cannot_create_branch_or_company_settings():
    co, br, owner, cashier = setup()
    c = APIClient(); c.force_authenticate(user=cashier)
    r = c.post('/api/v1/branches/', {'company': str(co.id), 'code':'X', 'name':'X'}, format='json')
    assert r.status_code in (403,401)
