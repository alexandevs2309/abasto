import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model

from apps.tenancy.models import Company, Branch
from apps.identity.models import Membership
from apps.catalog.models import Product
from apps.cash.models import Terminal, CashRegister

User = get_user_model()


@pytest.mark.django_db
def test_branch_scoped_membership_cannot_open_cash_in_other_branch():
    company = Company.objects.create(name='ScopeCo')
    b1 = Branch.objects.create(company=company, name='B1', code='B1')
    b2 = Branch.objects.create(company=company, name='B2', code='B2')
    t2 = Terminal.objects.create(company=company, branch=b2, name='T2', code='T2')
    reg2 = CashRegister.objects.create(company=company, branch=b2, terminal=t2, name='Caja2')

    u = User.objects.create_user(username='scoped_cashier', password='x')
    Membership.objects.create(user=u, company=company, branch=b1, role=Membership.ROLE_CASHIER, is_active=True)

    api = APIClient(); api.force_authenticate(u)
    r = api.post('/api/v1/cash-sessions/open/', {'cash_register': str(reg2.id), 'opening_amount': '0.00'}, format='json')
    assert r.status_code == 403
