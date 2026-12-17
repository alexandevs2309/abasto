import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from apps.tenancy.models import Company
from apps.identity.models import User, Membership
from apps.customers.models import Customer, CustomerLedgerEntry


@pytest.mark.django_db
def test_customer_crud_and_balance():
    company = Company.objects.create(name='C1')
    owner = User.objects.create_user(username='ownc', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    client = APIClient(); client.force_authenticate(user=owner)
    res = client.post('/api/v1/customers/', {'company': str(company.id), 'name': 'Juan', 'phone': '809', 'credit_limit': '1000.00', 'is_active': True}, format='json')
    assert res.status_code == 201, res.json()
    cid = res.json()['id']
    # create debit manually
    CustomerLedgerEntry.objects.create(company=company, customer_id=cid, entry_type='DEBIT', amount=Decimal('200.00'), reference_type='SALE', reference_id='x')
    # payment
    p = client.post('/api/v1/customers/payments/', {'customer': cid, 'amount': '50.00', 'idempotency_key': 'p1'}, format='json')
    assert p.status_code == 201
    # idempotent same
    p2 = client.post('/api/v1/customers/payments/', {'customer': cid, 'amount': '50.00', 'idempotency_key': 'p1'}, format='json')
    assert p2.status_code == 200
    assert p2.json()['id'] == p.json()['id']
    # overpay blocked
    p3 = client.post('/api/v1/customers/payments/', {'customer': cid, 'amount': '999.00', 'idempotency_key': 'p2'}, format='json')
    assert p3.status_code == 400

@pytest.mark.django_db
def test_credit_sale_creates_ledger_debit():
    from apps.catalog.models import Product
    from apps.cash.models import Terminal, CashRegister, CashSession
    from apps.tenancy.models import Branch
    company = Company.objects.create(name='C2')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='ownc2', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    product = Product.objects.create(company=company, sku='P1', name='P1', price=Decimal('100.00'), stock_qty=Decimal('10.000'), track_inventory=True)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('0.00'), expected_amount=Decimal('0.00'))
    client = APIClient(); client.force_authenticate(user=owner)
    # create customer
    c = client.post('/api/v1/customers/', {'company': str(company.id), 'name': 'Cliente Fiado', 'phone':'1','credit_limit':'500.00','is_active':True}, format='json').json()
    res = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id), 'cash_session': str(session.id),
        'customer': c['id'],
        'idempotency_key': 'credit-sale-1',
        'lines':[{'product': str(product.id), 'quantity':'1', 'discount_amount':'0.00'}],
        'payments':[{'method':'CREDIT','amount':'100.00'}]
    }, format='json')
    assert res.status_code == 201, res.json()
    product.refresh_from_db()
    assert product.stock_qty == Decimal('9.000')
    entries = CustomerLedgerEntry.objects.filter(customer_id=c['id'])
    assert entries.count() == 1
    assert entries.first().entry_type == 'DEBIT'
    assert entries.first().amount == Decimal('100.00')
