import pytest
from decimal import Decimal
from rest_framework.test import APIClient

from apps.identity.models import User, Membership
from apps.tenancy.models import Company, Branch
from apps.catalog.models import Category, Product
from apps.cash.models import Terminal, CashRegister, CashSession
from apps.sales.models import Sale, SaleLine


@pytest.mark.django_db
def test_create_fiscal_document_for_confirmed_sale():
    co = Company.objects.create(name='Co', business_type='colmado')
    b = Branch.objects.create(company=co, name='B1', code='B1')
    t = Terminal.objects.create(company=co, branch=b, name='T1', code='T1')
    r = CashRegister.objects.create(company=co, branch=b, terminal=t, name='R1')
    admin = User.objects.create_user(username='fadmin', password='pass12345')
    Membership.objects.create(user=admin, company=co, branch=None, role=Membership.ROLE_ADMIN, is_active=True)
    session = CashSession.objects.create(company=co, branch=b, cash_register=r, opened_by=admin, status=CashSession.STATUS_OPEN, opening_amount=Decimal('0.00'), expected_amount=Decimal('0.00'))
    cat = Category.objects.create(company=co, name='Cat')
    p = Product.objects.create(company=co, category=cat, sku='P1', name='Prod', price=Decimal('100.00'), cost=Decimal('50.00'), stock_qty=Decimal('10.000'))
    sale = Sale.objects.create(company=co, branch=b, terminal=t, cash_session=session, created_by=admin, sale_number='S-1', status=Sale.STATUS_CONFIRMED, subtotal=Decimal('100.00'), total=Decimal('100.00'), amount_paid=Decimal('100.00'), idempotency_key='k1')
    SaleLine.objects.create(sale=sale, product=p, sku='P1', product_name='Prod', quantity=Decimal('1.000'), unit_price=Decimal('100.00'), discount_amount=Decimal('0.00'), tax_rate=Decimal('0.00'), tax_amount=Decimal('0.00'), line_total=Decimal('100.00'))

    c = APIClient()
    c.force_authenticate(user=admin)
    res = c.post('/api/v1/fiscal-documents/', {'company': str(co.id), 'sale': str(sale.id), 'tipo_documento': '32'}, format='json')
    assert res.status_code == 201
    assert str(res.data['sale']) == str(sale.id)
    assert res.data['status'] == 'DRAFT'

    # idempotent
    res2 = c.post('/api/v1/fiscal-documents/', {'company': str(co.id), 'sale': str(sale.id), 'tipo_documento': '32'}, format='json')
    assert res2.status_code == 200
    assert res2.data['id'] == res.data['id']
