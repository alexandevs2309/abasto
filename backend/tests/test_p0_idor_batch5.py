import pytest
from decimal import Decimal
from rest_framework.test import APIClient

from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership
from apps.catalog.models import Category, Product
from apps.cash.models import Terminal, CashRegister, CashSession, CashMovement
from apps.inventory.models import InventoryMovement


def setup(name, prefix):
    co = Company.objects.create(name=name)
    br = Branch.objects.create(company=co, code=f'{prefix}B', name=f'{prefix}B')
    u = User.objects.create_user(username=f'{prefix}_owner', password='pass12345')
    Membership.objects.create(user=u, company=co, role=Membership.ROLE_OWNER, is_active=True)
    t = Terminal.objects.create(company=co, branch=br, code=f'{prefix}T', name=f'{prefix}T')
    r = CashRegister.objects.create(company=co, branch=br, terminal=t, name=f'{prefix}R')
    s = CashSession.objects.create(company=co, branch=br, cash_register=r, opened_by=u, opening_amount=Decimal('0'), expected_amount=Decimal('0'))
    cat = Category.objects.create(company=co, name=f'{prefix}Cat')
    p = Product.objects.create(company=co, category=cat, sku=f'{prefix}SKU', name=f'{prefix}P', price=Decimal('10.00'), stock_qty=Decimal('10.000'), track_inventory=True)
    m = CashMovement.objects.create(company=co, branch=br, session=s, movement_type='IN', amount=Decimal('5.00'), reason='test', created_by=u)
    im = InventoryMovement.objects.create(company=co, branch=br, product=p, movement_type='IN', quantity=Decimal('1.000'), note='t', created_by=u)
    return dict(company=co, branch=br, user=u, product=p, cash_movement=m, inv_movement=im, session=s)


def auth_client(company, username):
    u = User.objects.create_user(username=username, password='pass12345')
    Membership.objects.create(user=u, company=company, role=Membership.ROLE_ADMIN, is_active=True)
    c = APIClient(); c.force_authenticate(user=u)
    return c


@pytest.mark.django_db
def test_cross_company_cash_movement_detail_blocked():
    a=setup('A','b5a'); b=setup('B','b5b')
    c=auth_client(a['company'],'b5_att')
    r=c.get(f"/api/v1/cash-movements/{b['cash_movement'].id}/")
    assert r.status_code in (403,404)


@pytest.mark.django_db
def test_cross_company_inventory_movement_detail_blocked():
    a=setup('A','b5c'); b=setup('B','b5d')
    c=auth_client(a['company'],'b5_att2')
    r=c.get(f"/api/v1/inventory-movements/{b['inv_movement'].id}/")
    assert r.status_code in (403,404)


@pytest.mark.django_db
def test_cross_company_company_patch_blocked():
    a=setup('A','b5e'); b=setup('B','b5f')
    c=auth_client(a['company'],'b5_att3')
    r=c.patch(f"/api/v1/companies/{b['company'].id}/", {'name':'HACK'}, format='json')
    assert r.status_code in (403,404)
    b['company'].refresh_from_db(); assert b['company'].name != 'HACK'
