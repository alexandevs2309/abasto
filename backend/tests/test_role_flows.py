import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model

from apps.tenancy.models import Company, Branch
from apps.identity.models import Membership
from apps.catalog.models import Product
from apps.cash.models import Terminal, CashRegister, CashSession

User = get_user_model()


def _mk(username, company, role, branch=None):
    u = User.objects.create_user(username=username, password='x')
    Membership.objects.create(user=u, company=company, role=role, is_active=True, branch=branch)
    return u


@pytest.mark.django_db
def test_role_flows_cashier_warehouse_auditor():
    company = Company.objects.create(name='FlowCo')
    branch = Branch.objects.create(company=company, name='Main', code='M')
    term = Terminal.objects.create(company=company, branch=branch, name='T1', code='T1')
    reg = CashRegister.objects.create(company=company, branch=branch, terminal=term, name='Caja1')
    product = Product.objects.create(company=company, sku='F1', barcode='F1', name='Cafe', cost=Decimal('10.00'), price=Decimal('20.00'), stock_qty=Decimal('5.000'), is_active=True)

    admin = _mk('flow_admin', company, Membership.ROLE_ADMIN)
    cashier = _mk('flow_cashier', company, Membership.ROLE_CASHIER)
    warehouse = _mk('flow_wh', company, Membership.ROLE_WAREHOUSE)
    auditor = _mk('flow_aud', company, Membership.ROLE_AUDITOR)

    # admin opens cash
    a = APIClient(); a.force_authenticate(admin)
    r = a.post('/api/v1/cash-sessions/open/', {'cash_register': str(reg.id), 'opening_amount': '100.00'}, format='json')
    assert r.status_code == 201
    session_id = r.data['id']

    # cashier can confirm sale
    c = APIClient(); c.force_authenticate(cashier)
    sale = c.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(term.id), 'cash_session': session_id,
        'idempotency_key': 'flow-sale-1',
        'lines': [{'product': str(product.id), 'quantity': '1.000', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '20.00'}],
    }, format='json')
    assert sale.status_code == 201

    # cashier cannot manage users (admin endpoint) / cannot see admin-only settings actions (capability enforced)
    from apps.core.permissions import user_has_capability
    assert user_has_capability(cashier, company.id, 'create_sales') is True
    assert user_has_capability(cashier, company.id, 'manage_users') is False

    # warehouse can create inventory movement but cannot create sales
    w = APIClient(); w.force_authenticate(warehouse)
    inv = w.post('/api/v1/inventory-movements/', {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(product.id),
        'movement_type': 'IN', 'quantity': '2.000', 'note': 'recepcion', 'idempotency_key': 'flow-inv-1'
    }, format='json')
    assert inv.status_code == 201
    sale2 = w.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(term.id), 'cash_session': session_id,
        'idempotency_key': 'flow-sale-2',
        'lines': [{'product': str(product.id), 'quantity': '1.000', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '20.00'}],
    }, format='json')
    assert sale2.status_code in (401, 403)

    # auditor read-only
    au = APIClient(); au.force_authenticate(auditor)
    rs = au.get(f'/api/v1/sales/?company={company.id}')
    assert rs.status_code == 200
    denied = au.post('/api/v1/inventory-movements/', {
        'company': str(company.id), 'branch': str(branch.id), 'product': str(product.id),
        'movement_type': 'IN', 'quantity': '1.000', 'note': 'x', 'idempotency_key': 'flow-inv-2'
    }, format='json')
    assert denied.status_code == 403
