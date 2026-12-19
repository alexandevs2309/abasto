import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from apps.tenancy.models import Company, Branch
from apps.identity.models import Membership
from apps.sync.models import SyncOutbox, SyncInbox
from apps.cash.models import Terminal, CashRegister, CashSession
from apps.catalog.models import Product

User = get_user_model()


@pytest.mark.django_db
def test_sync_push_is_idempotent_and_scoped():
    owner = User.objects.create_user(username='so1', password='x')
    other = User.objects.create_user(username='so2', password='x')
    c1 = Company.objects.create(name='C1')
    c2 = Company.objects.create(name='C2')
    Membership.objects.create(user=owner, company=c1, role=Membership.ROLE_OWNER, is_active=True)
    Membership.objects.create(user=other, company=c2, role=Membership.ROLE_OWNER, is_active=True)

    api = APIClient()
    api.force_authenticate(user=owner)
    payload = {
        'company': str(c1.id),
        'device_id': 'dev-1',
        'events': [
            {'event_type':'sale.confirmed.v1','entity_type':'Sale','entity_id':'s1','idempotency_key':'k1','payload':{'x':1}},
        ]
    }
    r1 = api.post('/api/v1/sync/push/', payload, format='json')
    assert r1.status_code == 200
    assert r1.data['results'][0]['status'] == 'ACK'
    assert SyncInbox.objects.filter(company=c1, idempotency_key='k1').count() == 1

    r2 = api.post('/api/v1/sync/push/', payload, format='json')
    assert r2.status_code == 200
    assert r2.data['results'][0]['status'] == 'DUPLICATE'
    assert SyncInbox.objects.filter(company=c1, idempotency_key='k1').count() == 1

    # cross-company blocked
    bad = dict(payload)
    bad['company'] = str(c2.id)
    r3 = api.post('/api/v1/sync/push/', bad, format='json')
    assert r3.status_code == 403


@pytest.mark.django_db
def test_sync_pull_and_ack_outbox():
    owner = User.objects.create_user(username='sp1', password='x')
    company = Company.objects.create(name='C3')
    branch = Branch.objects.create(company=company, name='B1', code='B1')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER, is_active=True)
    terminal = Terminal.objects.create(company=company, branch=branch, name='T1', code='T1')
    reg = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='R1')
    session = CashSession.objects.create(company=company, branch=branch, cash_register=reg, opened_by=owner, status=CashSession.STATUS_OPEN, opening_amount=Decimal('0.00'), expected_amount=Decimal('0.00'))
    p = Product.objects.create(company=company, sku='S1', barcode='S1', name='P1', cost=Decimal('1.00'), price=Decimal('10.00'), tax_rate=Decimal('0.00'), stock_qty=Decimal('5.000'), is_active=True)

    api = APIClient()
    api.force_authenticate(user=owner)
    # create sale -> outbox event
    r = api.post('/api/v1/sales/confirm/', {
        'company': str(company.id), 'branch': str(branch.id), 'terminal': str(terminal.id),
        'cash_session': str(session.id), 'idempotency_key': 'sync-sale-2', 'source':'POS',
        'lines':[{'product': str(p.id), 'quantity':'1.000', 'discount_amount':'0.00'}],
        'payments':[{'method':'CASH','amount':'10.00'}]
    }, format='json')
    assert r.status_code == 201
    assert SyncOutbox.objects.filter(company=company, status=SyncOutbox.STATUS_PENDING).exists()

    pull = api.get(f'/api/v1/sync/pull/?company={company.id}')
    assert pull.status_code == 200
    ids = [e['id'] for e in pull.data['events']]
    assert len(ids) >= 1

    ack = api.post('/api/v1/sync/ack/', {'company': str(company.id), 'ids': ids}, format='json')
    assert ack.status_code == 200
    assert ack.data['acked'] >= 1
    assert not SyncOutbox.objects.filter(company=company, id__in=ids, status=SyncOutbox.STATUS_PENDING).exists()

@pytest.mark.django_db
def test_sync_push_rejects_unknown_schema_and_payload_conflict():
    owner = User.objects.create_user(username='so10', password='x')
    company = Company.objects.create(name='C10')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER, is_active=True)
    api = APIClient(); api.force_authenticate(user=owner)

    bad_schema = {'company': str(company.id), 'events':[{'event_type':'x.v1','entity_type':'X','entity_id':'1','idempotency_key':'k10','schema_version':99,'payload':{}}]}
    r = api.post('/api/v1/sync/push/', bad_schema, format='json')
    assert r.status_code == 200
    assert r.data['results'][0]['code'] == 'unsupported_schema_version'

    ok = {'company': str(company.id), 'events':[{'event_type':'x.v1','entity_type':'X','entity_id':'1','idempotency_key':'k11','schema_version':1,'payload':{'a':1}}]}
    r1 = api.post('/api/v1/sync/push/', ok, format='json')
    assert r1.data['results'][0]['status'] == 'ACK'
    conflict = {'company': str(company.id), 'events':[{'event_type':'x.v1','entity_type':'X','entity_id':'1','idempotency_key':'k11','schema_version':1,'payload':{'a':2}}]}
    r2 = api.post('/api/v1/sync/push/', conflict, format='json')
    assert r2.data['results'][0]['code'] == 'payload_conflict'


@pytest.mark.django_db
def test_sync_device_revoked_and_cross_company_blocked():
    owner = User.objects.create_user(username='so20', password='x')
    other = User.objects.create_user(username='so21', password='x')
    c1 = Company.objects.create(name='C20')
    c2 = Company.objects.create(name='C21')
    Membership.objects.create(user=owner, company=c1, role=Membership.ROLE_OWNER, is_active=True)
    Membership.objects.create(user=other, company=c2, role=Membership.ROLE_OWNER, is_active=True)

    api = APIClient(); api.force_authenticate(user=owner)
    reg = api.post('/api/v1/sync/devices/', {'company': str(c1.id), 'name': 'Caja 1'}, format='json')
    assert reg.status_code == 201
    device_id = reg.data['id']
    device_token = reg.data['device_token']
    assert device_token
    assert reg.data['token_hint']

    # cross-company cannot use device
    api2 = APIClient(); api2.force_authenticate(user=other)
    r = api2.post('/api/v1/sync/push/', {'company': str(c1.id), 'device_id': device_id, 'events':[{'event_type':'x','entity_type':'X','entity_id':'1','idempotency_key':'k20','payload':{}}]}, format='json')
    assert r.status_code == 403

    # missing/invalid token blocked
    rbad = api.post('/api/v1/sync/push/', {'company': str(c1.id), 'device_id': device_id, 'events':[{'event_type':'x','entity_type':'X','entity_id':'1','idempotency_key':'k20b','payload':{}}]}, format='json')
    assert rbad.status_code == 403
    rbad2 = api.post('/api/v1/sync/push/', {'company': str(c1.id), 'device_id': device_id, 'events':[{'event_type':'x','entity_type':'X','entity_id':'1','idempotency_key':'k20c','payload':{}}]}, format='json', HTTP_X_DEVICE_TOKEN='wrong')
    assert rbad2.status_code == 403

    # valid token works
    rok = api.post('/api/v1/sync/push/', {'company': str(c1.id), 'device_id': device_id, 'events':[{'event_type':'x','entity_type':'X','entity_id':'1','idempotency_key':'k20d','payload':{}}]}, format='json', HTTP_X_DEVICE_TOKEN=device_token)
    assert rok.status_code == 200
    assert rok.data['results'][0]['status'] == 'ACK'

    # revoke device
    from apps.sync.models import Device
    Device.objects.filter(id=device_id).update(is_active=False)
    r2 = api.post('/api/v1/sync/push/', {'company': str(c1.id), 'device_id': device_id, 'events':[{'event_type':'x','entity_type':'X','entity_id':'1','idempotency_key':'k21','payload':{}}]}, format='json', HTTP_X_DEVICE_TOKEN=device_token)
    assert r2.status_code == 403

@pytest.mark.django_db
def test_sync_pull_cursor_is_deterministic_and_composite():
    owner = User.objects.create_user(username='sc1', password='x')
    company = Company.objects.create(name='CC')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER, is_active=True)
    # create outbox rows with same created_at
    from django.utils import timezone
    from datetime import timedelta
    ts = timezone.now()
    o1 = SyncOutbox.objects.create(company=company, entity_type='X', entity_id='1', event_type='x.v1', payload={}, idempotency_key='c1')
    o2 = SyncOutbox.objects.create(company=company, entity_type='X', entity_id='2', event_type='x.v1', payload={}, idempotency_key='c2')
    o3 = SyncOutbox.objects.create(company=company, entity_type='X', entity_id='3', event_type='x.v1', payload={}, idempotency_key='c3')
    SyncOutbox.objects.filter(id__in=[o1.id,o2.id,o3.id]).update(created_at=ts)

    api = APIClient(); api.force_authenticate(user=owner)
    r1 = api.get(f'/api/v1/sync/pull/?company={company.id}&limit=2')
    assert r1.status_code == 200
    assert len(r1.data['events']) == 2
    cursor = r1.data['next_cursor']
    assert cursor and cursor != ''
    ids1 = {e['id'] for e in r1.data['events']}

    r2 = api.get(f'/api/v1/sync/pull/?company={company.id}&limit=2&cursor={cursor}')
    assert r2.status_code == 200
    ids2 = {e['id'] for e in r2.data['events']}
    assert len(ids2) == 1
    assert ids1.isdisjoint(ids2)
    assert ids1 | ids2 == {str(o1.id), str(o2.id), str(o3.id)}
