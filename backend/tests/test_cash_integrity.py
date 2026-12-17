import pytest
from decimal import Decimal
from django.db import IntegrityError
from apps.tenancy.models import Company, Branch
from apps.identity.models import User
from apps.cash.models import Terminal, CashRegister, CashSession


@pytest.mark.django_db
def test_unique_open_session_constraint():
    company = Company.objects.create(name='A')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    user = User.objects.create_user(username='u', password='pass12345')
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    reg = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    CashSession.objects.create(company=company, branch=branch, cash_register=reg, opened_by=user, opening_amount=Decimal('0.00'), expected_amount=Decimal('0.00'))
    with pytest.raises(IntegrityError):
        CashSession.objects.create(company=company, branch=branch, cash_register=reg, opened_by=user, opening_amount=Decimal('0.00'), expected_amount=Decimal('0.00'))
