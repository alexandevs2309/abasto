import pytest
from django.contrib.auth import get_user_model
from apps.tenancy.models import Company
from apps.identity.models import Membership
from apps.core.permissions import user_capabilities

User = get_user_model()


@pytest.mark.django_db
def test_role_capabilities_matrix():
    company = Company.objects.create(name='CapsCo')
    roles = {
        'cashier': Membership.ROLE_CASHIER,
        'supervisor': Membership.ROLE_SUPERVISOR,
        'admin': Membership.ROLE_ADMIN,
        'auditor': Membership.ROLE_AUDITOR,
        'warehouse': Membership.ROLE_WAREHOUSE,
    }
    users = {}
    for name, role in roles.items():
        u = User.objects.create_user(username=f'u_{name}', password='x')
        Membership.objects.create(user=u, company=company, role=role, is_active=True)
        users[name] = u

    cashier = user_capabilities(users['cashier'], company.id)
    assert 'create_sales' in cashier
    assert 'open_cash' in cashier
    assert 'manage_purchases' not in cashier
    assert 'view_reports' not in cashier
    assert 'manage_users' not in cashier

    supervisor = user_capabilities(users['supervisor'], company.id)
    assert 'manage_purchases' in supervisor
    assert 'manage_users' not in supervisor
    assert 'view_reports' in supervisor

    admin = user_capabilities(users['admin'], company.id)
    assert 'manage_users' in admin
    assert 'void_purchases' in admin
    assert 'view_costs' in admin

    auditor = user_capabilities(users['auditor'], company.id)
    assert 'view_reports' in auditor
    assert 'view_audit' in auditor
    assert 'create_sales' not in auditor
    assert 'manage_purchases' not in auditor
    assert 'open_cash' not in auditor

    warehouse = user_capabilities(users['warehouse'], company.id)
    assert 'manage_inventory' in warehouse
    assert 'manage_purchases' in warehouse
    assert 'create_sales' not in warehouse
    assert 'view_cash' not in warehouse
