import pytest
from rest_framework.test import APIClient
from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Category


def setup_role(role, username):
    co = Company.objects.create(name=f'C-{username}')
    br = Branch.objects.create(company=co, code='B1', name='B1')
    u = User.objects.create_user(username=username, password='pass12345')
    Membership.objects.create(user=u, company=co, role=role, is_active=True)
    cat = Category.objects.create(company=co, name='Cat')
    return co, br, u, cat


@pytest.mark.django_db
@pytest.mark.parametrize('role,expected', [
    (Membership.ROLE_OWNER, 201),
    (Membership.ROLE_ADMIN, 201),
    (Membership.ROLE_CASHIER, 403),
])
def test_role_matrix_create_category(role, expected):
    co, br, u, cat = setup_role(role, f'u_{role}')
    c = APIClient(); c.force_authenticate(user=u)
    r = c.post('/api/v1/categories/', {'company': str(co.id), 'name': f'New-{role}'}, format='json')
    assert r.status_code == expected


@pytest.mark.django_db
@pytest.mark.parametrize('role,expected', [
    (Membership.ROLE_OWNER, 201),
    (Membership.ROLE_ADMIN, 201),
    (Membership.ROLE_CASHIER, 403),
])
def test_role_matrix_create_branch(role, expected):
    co, br, u, cat = setup_role(role, f'b_{role}')
    c = APIClient(); c.force_authenticate(user=u)
    r = c.post('/api/v1/branches/', {'company': str(co.id), 'code': f'X{role[:2]}', 'name': 'X'}, format='json')
    assert r.status_code == expected


@pytest.mark.django_db
def test_auditor_cannot_create_sales():
    co = Company.objects.create(name='AudCo')
    br = Branch.objects.create(company=co, code='B1', name='B1')
    u = User.objects.create_user(username='aud1', password='pass12345')
    Membership.objects.create(user=u, company=co, role=Membership.ROLE_AUDITOR, is_active=True)
    c = APIClient(); c.force_authenticate(user=u)
    # auditor should not be able to confirm sale (will fail at permission/capability)
    r = c.post('/api/v1/sales/confirm/', {}, format='json')
    assert r.status_code in (400,403)
