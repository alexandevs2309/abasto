import os
import threading
import pytest
from decimal import Decimal
from django.db import close_old_connections
from django.db.models import Sum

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
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=30)
    return results, errors


def _setup():
    from apps.tenancy.models import Company, Branch
    from apps.identity.models import User, Membership
    from apps.catalog.models import Product
    company = Company.objects.create(name='InvPG')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    owner = User.objects.create_user(username=f'owner_{company.id.hex[:6]}', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    product = Product.objects.create(company=company, sku='PG-1', name='PG Prod', price=Decimal('10.00'), cost=Decimal('5.00'), stock_qty=Decimal('1.000'), track_inventory=True)
    return company, branch, owner, product


@pytest.mark.django_db(transaction=True)
def test_two_outs_concurrent_do_not_oversell_stock():
    from rest_framework.test import APIClient
    from apps.inventory.models import InventoryMovement
    company, branch, owner, product = _setup()

    def call(i):
        client = APIClient(); client.force_authenticate(user=owner)
        return client.post('/api/v1/inventory-movements/', {
            'company': str(company.id), 'branch': str(branch.id), 'product': str(product.id),
            'movement_type': 'OUT', 'quantity': '1.000', 'note': f'out-{i}', 'idempotency_key': f'pg-out-{i}'
        }, format='json')

    results, errors = _run_threads(call, n=2)
    statuses = [r.status_code for r in results if r is not None]
    # exactly one success
    assert statuses.count(201) == 1
    product.refresh_from_db()
    assert Decimal(product.stock_qty) == Decimal('0.000')
    outs = InventoryMovement.objects.filter(company=company, product=product, movement_type='OUT').count()
    assert outs == 1


@pytest.mark.django_db(transaction=True)
def test_two_ins_concurrent_both_applied():
    from rest_framework.test import APIClient
    company, branch, owner, product = _setup()

    def call(i):
        client = APIClient(); client.force_authenticate(user=owner)
        return client.post('/api/v1/inventory-movements/', {
            'company': str(company.id), 'branch': str(branch.id), 'product': str(product.id),
            'movement_type': 'IN', 'quantity': '1.000', 'note': f'in-{i}', 'idempotency_key': f'pg-in-{i}'
        }, format='json')

    results, errors = _run_threads(call, n=2)
    assert not any(errors), errors
    assert [r.status_code for r in results] == [201, 201]
    product.refresh_from_db()
    assert Decimal(product.stock_qty) == Decimal('3.000')


@pytest.mark.django_db(transaction=True)
def test_concurrent_adjustments_preserve_integrity():
    from rest_framework.test import APIClient
    from apps.inventory.models import InventoryMovement
    company, branch, owner, product = _setup()  # stock 1

    def call(i):
        qty = '-1.000' if i == 0 else '1.000'
        client = APIClient(); client.force_authenticate(user=owner)
        return client.post('/api/v1/inventory-movements/', {
            'company': str(company.id), 'branch': str(branch.id), 'product': str(product.id),
            'movement_type': 'ADJUSTMENT', 'quantity': qty, 'note': f'adj-{i}', 'idempotency_key': f'pg-adj-{i}'
        }, format='json')

    results, errors = _run_threads(call, n=2)
    statuses = [r.status_code for r in results if r is not None]
    # both can succeed in some order, or one may fail if -1 applied first on stock 1 -> 0 then +1 ok; but ordering may vary
    # invariant: stock == 1 + sum(applied deltas) and never negative
    product.refresh_from_db()
    applied = InventoryMovement.objects.filter(company=company, product=product, movement_type='ADJUSTMENT').aggregate(t=Sum('quantity'))['t'] or Decimal('0')
    assert Decimal(product.stock_qty) == (Decimal('1.000') + Decimal(applied)).quantize(Decimal('0.001'))
    assert Decimal(product.stock_qty) >= Decimal('0.000')
    assert statuses.count(201) >= 1


@pytest.mark.django_db(transaction=True)
def test_concurrent_same_idempotency_key_same_payload_single_movement():
    from rest_framework.test import APIClient
    from apps.inventory.models import InventoryMovement
    company, branch, owner, product = _setup()

    def call(i):
        client = APIClient(); client.force_authenticate(user=owner)
        return client.post('/api/v1/inventory-movements/', {
            'company': str(company.id), 'branch': str(branch.id), 'product': str(product.id),
            'movement_type': 'IN', 'quantity': '2.000', 'note': 'same', 'idempotency_key': 'pg-idem-same'
        }, format='json')

    results, errors = _run_threads(call, n=2)
    statuses = [r.status_code for r in results if r is not None]
    assert all(s == 201 for s in statuses)
    assert InventoryMovement.objects.filter(company=company, idempotency_key='pg-idem-same').count() == 1
    product.refresh_from_db()
    assert Decimal(product.stock_qty) == Decimal('3.000')


@pytest.mark.django_db(transaction=True)
def test_manual_out_concurrent_with_sale_prevents_negative_stock():
    from rest_framework.test import APIClient
    from apps.cash.models import Terminal, CashRegister, CashSession
    from apps.sales.models import Sale
    company, branch, owner, product = _setup()  # stock 1
    terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='T1')
    register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=register, opened_by=owner, opening_amount=Decimal('100.00'), expected_amount=Decimal('100.00'))

    def sale_call(_i):
        client = APIClient(); client.force_authenticate(user=owner)
        return client.post('/api/v1/sales/confirm/', {
            'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
            'cash_session': str(session.id), 'idempotency_key': 'pg-sale-vs-out',
            'lines': [{'product': str(product.id), 'quantity': '1', 'discount_amount': '0.00'}],
            'payments': [{'method': 'CASH', 'amount': '10.00'}],
        }, format='json')

    def out_call(_i):
        client = APIClient(); client.force_authenticate(user=owner)
        return client.post('/api/v1/inventory-movements/', {
            'company': str(company.id), 'branch': str(branch.id), 'product': str(product.id),
            'movement_type': 'OUT', 'quantity': '1.000', 'note': 'manual', 'idempotency_key': 'pg-out-vs-sale'
        }, format='json')

    barrier = threading.Barrier(2)
    results = [None, None]
    errors = [None, None]
    def worker(i, fn):
        close_old_connections()
        try:
            barrier.wait(timeout=10)
            results[i] = fn(i)
        except Exception as e:
            errors[i] = e
        finally:
            close_old_connections()
    t1 = threading.Thread(target=worker, args=(0, sale_call))
    t2 = threading.Thread(target=worker, args=(1, out_call))
    t1.start(); t2.start(); t1.join(timeout=30); t2.join(timeout=30)

    statuses = [r.status_code for r in results if r is not None]
    assert statuses.count(201) == 1
    product.refresh_from_db()
    assert Decimal(product.stock_qty) == Decimal('0.000')
    sale_count = Sale.objects.filter(company=company, status='CONFIRMED').count()
    from apps.inventory.models import InventoryMovement
    out_count = InventoryMovement.objects.filter(company=company, product=product, movement_type='OUT').count()
    assert sale_count + out_count == 1
