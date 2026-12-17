import os
import threading
import pytest
from decimal import Decimal
from django.db.models import Sum
from django.db import close_old_connections

pytestmark = pytest.mark.skipif(
    os.environ.get('TEST_POSTGRES', '0') != '1',
    reason='Requiere PostgreSQL real. Ejecutar con TEST_POSTGRES=1 y DB_* apuntando a PG.'
)


def _run_threads(fn, n=2):
    barrier = threading.Barrier(n)
    results = [None] * n
    errors = [None] * n

    def worker(i):
        close_old_connections()
        try:
            barrier.wait(timeout=10)
            results[i] = fn(i)
        except Exception as e:
            errors[i] = e
        finally:
            close_old_connections()

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(n)]
    for t in threads: t.start()
    for t in threads: t.join(timeout=30)
    return results, errors


@pytest.mark.django_db(transaction=True)
def test_sale_number_sequence_concurrent_same_company():
    from apps.tenancy.models import Company, Branch
    from apps.identity.models import User, Membership
    from apps.catalog.models import Product
    from apps.cash.models import Terminal, CashRegister, CashSession
    from rest_framework.test import APIClient
    from apps.sales.models import Sale

    company = Company.objects.create(name='A')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='owner', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('100.00'), expected_amount=Decimal('100.00'))
    product = Product.objects.create(company=company, sku='P1', name='P1', price=Decimal('10.00'), stock_qty=Decimal('100.000'))

    def make_call(i):
        client = APIClient(); client.force_authenticate(user=owner)
        return client.post('/api/v1/sales/confirm/', {
            'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
            'cash_session': str(session.id), 'idempotency_key': f'pg-conc-{i}',
            'lines': [{'product': str(product.id), 'quantity': '1', 'discount_amount': '0.00'}],
            'payments': [{'method': 'CASH', 'amount': '10.00'}],
        }, format='json')

    results, errors = _run_threads(make_call, n=2)
    assert not any(errors), errors
    assert all(r.status_code == 201 for r in results)
    numbers = list(Sale.objects.filter(company=company).values_list('sale_number', flat=True))
    assert len(numbers) == 2
    assert len(set(numbers)) == 2


@pytest.mark.django_db(transaction=True)
def test_inventory_oversell_prevented_concurrent():
    from apps.tenancy.models import Company, Branch
    from apps.identity.models import User, Membership
    from apps.catalog.models import Product
    from apps.cash.models import Terminal, CashRegister, CashSession
    from rest_framework.test import APIClient
    from apps.sales.models import Sale

    company = Company.objects.create(name='B')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='owner2', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('100.00'), expected_amount=Decimal('100.00'))
    product = Product.objects.create(company=company, sku='P1', name='P1', price=Decimal('10.00'), stock_qty=Decimal('1.000'))

    def make_call(i):
        client = APIClient(); client.force_authenticate(user=owner)
        return client.post('/api/v1/sales/confirm/', {
            'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
            'cash_session': str(session.id), 'idempotency_key': f'pg-stock-{i}',
            'lines': [{'product': str(product.id), 'quantity': '1', 'discount_amount': '0.00'}],
            'payments': [{'method': 'CASH', 'amount': '10.00'}],
        }, format='json')

    results, errors = _run_threads(make_call, n=2)
    # one should succeed, one should fail (insufficient stock) or be blocked then fail
    statuses = [r.status_code for r in results if r is not None]
    # allow that an error was raised as DB exception in thread; treat as failure but check invariants
    assert Sale.objects.filter(company=company, status='CONFIRMED').count() == 1
    product.refresh_from_db()
    assert Decimal(product.stock_qty) == Decimal('0.000')

from django.db import IntegrityError, transaction


@pytest.mark.django_db(transaction=True)
def test_cash_open_concurrent_only_one_open_session():
    from apps.tenancy.models import Company, Branch
    from apps.identity.models import User, Membership
    from apps.cash.models import Terminal, CashRegister, CashSession
    from rest_framework.test import APIClient

    company = Company.objects.create(name='C')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='owner3', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')

    def open_call(i):
        client = APIClient(); client.force_authenticate(user=owner)
        return client.post('/api/v1/cash-sessions/open/', {
            'cash_register': str(register.id),
            'opening_amount': '100.00',
            'note': f'open-{i}'
        }, format='json')

    results, errors = _run_threads(open_call, n=2)
    statuses = [r.status_code for r in results if r is not None]
    # one should succeed, other should fail (400/IntegrityError handled)
    assert statuses.count(201) == 1
    assert CashSession.objects.filter(cash_register=register, status='OPEN').count() == 1


@pytest.mark.django_db(transaction=True)
def test_return_concurrent_same_qty_does_not_over_return():
    from apps.tenancy.models import Company, Branch
    from apps.identity.models import User, Membership
    from apps.catalog.models import Product
    from apps.cash.models import Terminal, CashRegister, CashSession
    from apps.sales.models import SaleLine
    from rest_framework.test import APIClient

    company = Company.objects.create(name='D')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='owner4', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('100.00'), expected_amount=Decimal('100.00'))
    product = Product.objects.create(company=company, sku='P1', name='P1', price=Decimal('10.00'), stock_qty=Decimal('10.000'))

    client = APIClient(); client.force_authenticate(user=owner)
    res = client.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'ret-conc-sale',
        'lines': [{'product': str(product.id), 'quantity': '5', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '50.00'}],
    }, format='json')
    assert res.status_code == 201
    sale_id = res.json()['id']
    line_id = res.json()['lines'][0]['id']

    def ret_call(i):
        client = APIClient(); client.force_authenticate(user=owner)
        return client.post(f'/api/v1/sales/{sale_id}/returns/', {
            'idempotency_key': f'ret-conc-{i}',
            'reason': 'concurrent',
            'refund_method': 'CASH',
            'lines': [{'sale_line': line_id, 'quantity': '4'}],
        }, format='json')

    results, errors = _run_threads(ret_call, n=2)
    statuses = [r.status_code for r in results if r is not None]
    assert statuses.count(201) == 1
    # total returned must not exceed sold
    from apps.sales.models import SaleReturnLine
    total = SaleReturnLine.objects.filter(sale_line_id=line_id).aggregate(t=Sum('quantity'))['t'] or Decimal('0')
    assert total <= Decimal('5.000')


@pytest.mark.django_db(transaction=True)
def test_idempotent_sale_confirm_concurrent_same_key_same_payload():
    from apps.tenancy.models import Company, Branch
    from apps.identity.models import User, Membership
    from apps.catalog.models import Product
    from apps.cash.models import Terminal, CashRegister, CashSession
    from apps.sales.models import Sale
    from rest_framework.test import APIClient

    company = Company.objects.create(name='E')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='owner5', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('100.00'), expected_amount=Decimal('100.00'))
    product = Product.objects.create(company=company, sku='P1', name='P1', price=Decimal('10.00'), stock_qty=Decimal('100.000'))

    payload = {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'same-key',
        'lines': [{'product': str(product.id), 'quantity': '1', 'discount_amount': '0.00'}],
        'payments': [{'method': 'CASH', 'amount': '10.00'}],
    }

    def call(i):
        client = APIClient(); client.force_authenticate(user=owner)
        return client.post('/api/v1/sales/confirm/', payload, format='json')

    results, errors = _run_threads(call, n=2)
    statuses = [r.status_code for r in results if r is not None]
    assert all(s in (200, 201) for s in statuses)
    assert Sale.objects.filter(company=company, idempotency_key='same-key').count() == 1


@pytest.mark.django_db(transaction=True)
def test_cash_close_concurrent_only_one_wins():
    from apps.tenancy.models import Company, Branch
    from apps.identity.models import User, Membership
    from apps.cash.models import Terminal, CashRegister, CashSession
    from rest_framework.test import APIClient

    company = Company.objects.create(name='F')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username='owner6', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('100.00'), expected_amount=Decimal('100.00'))

    def close_call(i):
        client = APIClient(); client.force_authenticate(user=owner)
        return client.post(f'/api/v1/cash-sessions/{session.id}/close/', {'counted_amount': '100.00', 'note': f'c{i}'}, format='json')

    results, errors = _run_threads(close_call, n=2)
    statuses = [r.status_code for r in results if r is not None]
    assert statuses.count(200) == 1
    session.refresh_from_db()
    assert session.status == 'CLOSED'
