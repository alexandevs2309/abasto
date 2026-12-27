import pytest
from rest_framework.test import APIClient

from apps.identity.models import User, Membership
from apps.tenancy.models import Company, Branch
from apps.cash.models import Terminal, CashRegister, CashSession


@pytest.mark.django_db
def test_cashier_other_branch_cannot_close_or_summary_cash_session():
    co = Company.objects.create(name='Co', business_type='colmado')
    b1 = Branch.objects.create(company=co, name='B1', code='B1')
    b2 = Branch.objects.create(company=co, name='B2', code='B2')
    t1 = Terminal.objects.create(company=co, branch=b1, name='T1', code='T1')
    CashRegister.objects.create(company=co, branch=b1, terminal=t1, name='R1')
    t2 = Terminal.objects.create(company=co, branch=b2, name='T2', code='T2')
    r2 = CashRegister.objects.create(company=co, branch=b2, terminal=t2, name='R2')
    admin = User.objects.create_user(username='adminx2', password='pass12345')
    Membership.objects.create(user=admin, company=co, branch=None, role=Membership.ROLE_ADMIN, is_active=True)
    cashier = User.objects.create_user(username='cashx2', password='pass12345')
    Membership.objects.create(user=cashier, company=co, branch=b1, role=Membership.ROLE_CASHIER, is_active=True)

    c = APIClient()
    c.force_authenticate(user=admin)
    openr = c.post('/api/v1/cash-sessions/open/', {'cash_register': str(r2.id), 'opening_amount': '0', 'company': str(co.id)}, format='json')
    assert openr.status_code == 201, openr.data
    sid = openr.data['id']

    c.force_authenticate(user=cashier)
    s = c.get(f'/api/v1/cash-sessions/{sid}/summary/', {'company': str(co.id)})
    cl = c.post(f'/api/v1/cash-sessions/{sid}/close/', {'counted_amount': '0', 'note': ''}, format='json')
    assert s.status_code in (403, 404)
    assert cl.status_code in (403, 404)
