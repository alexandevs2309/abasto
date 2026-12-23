import pytest
from rest_framework.test import APIClient
from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership


def setup():
    co = Company.objects.create(name='R3')
    br = Branch.objects.create(company=co, code='B1', name='B1')
    owner = User.objects.create_user(username='r3_owner', password='pass12345')
    Membership.objects.create(user=owner, company=co, role=Membership.ROLE_OWNER, is_active=True)
    cashier = User.objects.create_user(username='r3_cash', password='pass12345')
    Membership.objects.create(user=cashier, company=co, role=Membership.ROLE_CASHIER, is_active=True)
    return co, br, owner, cashier


@pytest.mark.django_db
def test_cashier_cannot_view_audit_logs():
    co, br, owner, cashier = setup()
    c = APIClient(); c.force_authenticate(user=cashier)
    r = c.get('/api/v1/audit-logs/')
    assert r.status_code in (403,401)


@pytest.mark.django_db
def test_cashier_cannot_delete_user_or_membership():
    co, br, owner, cashier = setup()
    c = APIClient(); c.force_authenticate(user=cashier)
    r1 = c.delete(f'/api/v1/users/{owner.id}/')
    r2 = c.delete(f'/api/v1/memberships/{owner.memberships.first().id}/')
    assert r1.status_code in (403,401,404,405)
    assert r2.status_code in (403,401,404)
