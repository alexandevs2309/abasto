import pytest
from rest_framework.test import APIClient
from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Category
from apps.cash.models import Terminal, CashRegister


def setup():
    co = Company.objects.create(name='R2')
    br = Branch.objects.create(company=co, code='B1', name='B1')
    owner = User.objects.create_user(username='r2_owner', password='pass12345')
    Membership.objects.create(user=owner, company=co, role=Membership.ROLE_OWNER, is_active=True)
    cashier = User.objects.create_user(username='r2_cash', password='pass12345')
    Membership.objects.create(user=cashier, company=co, role=Membership.ROLE_CASHIER, is_active=True)
    term = Terminal.objects.create(company=co, branch=br, code='T1', name='T1')
    reg = CashRegister.objects.create(company=co, branch=br, terminal=term, name='Caja')
    cat = Category.objects.create(company=co, name='Cat')
    return co, br, owner, cashier, term, reg, cat


@pytest.mark.django_db
def test_cashier_cannot_manage_terminals_registers_categories():
    co, br, owner, cashier, term, reg, cat = setup()
    c = APIClient(); c.force_authenticate(user=cashier)
    # terminals
    r1 = c.post('/api/v1/terminals/', {'company':str(co.id),'branch':str(br.id),'code':'X','name':'X'}, format='json')
    r2 = c.patch(f'/api/v1/terminals/{term.id}/', {'name':'HACK'}, format='json')
    # registers
    term2 = Terminal.objects.create(company=co, branch=br, code='T2', name='T2')
    r3 = c.post('/api/v1/cash-registers/', {'company':str(co.id),'branch':str(br.id),'terminal':str(term2.id),'name':'Caja2'}, format='json')
    r4 = c.patch(f'/api/v1/cash-registers/{reg.id}/', {'name':'HACK'}, format='json')
    # categories
    r5 = c.post('/api/v1/categories/', {'company':str(co.id),'name':'X'}, format='json')
    r6 = c.patch(f'/api/v1/categories/{cat.id}/', {'name':'HACK'}, format='json')
    assert r1.status_code in (403,401)
    assert r2.status_code in (403,401,404)
    assert r3.status_code in (403,401)
    assert r4.status_code in (403,401,404)
    assert r5.status_code in (403,401)
    assert r6.status_code in (403,401,404)
