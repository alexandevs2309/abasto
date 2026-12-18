import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from apps.tenancy.models import Company, Branch
from apps.identity.models import Membership
from apps.cash.models import Terminal, CashRegister, CashSession
from apps.catalog.models import Product
from apps.sync.models import SyncOutbox

User = get_user_model()


@pytest.mark.django_db
def test_sale_confirm_creates_outbox_event():
    company = Company.objects.create(name='SyncCo')
    branch = Branch.objects.create(company=company, name='B1', code='B1')
    user = User.objects.create_user(username='syncu', password='x')
    Membership.objects.create(user=user, company=company, role=Membership.ROLE_OWNER, is_active=True)
    terminal = Terminal.objects.create(company=company, branch=branch, name='T1', code='T1')
    reg = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='R1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=reg, opened_by=user, status=CashSession.STATUS_OPEN, opening_amount=Decimal('0.00'), expected_amount=Decimal('0.00'))
    p = Product.objects.create(company=company, sku='S1', barcode='S1', name='P1', cost=Decimal('1.00'), price=Decimal('10.00'), tax_rate=Decimal('0.00'), stock_qty=Decimal('5.000'), is_active=True)
    c = APIClient()
    c.force_authenticate(user=user)
    r = c.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'sync-sale-1', 'source':'POS',
        'lines':[{'product': str(p.id), 'quantity':'1.000', 'discount_amount':'0.00'}],
        'payments':[{'method':'CASH','amount':'10.00'}]
    }, format='json')
    assert r.status_code == 201
    assert SyncOutbox.objects.filter(company=company, event_type='sale.confirmed').count() == 1
