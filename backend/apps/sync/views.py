import hashlib, json, secrets
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.identity.models import Membership
from apps.tenancy.models import Company, Branch
from .models import SyncInbox, SyncOutbox, Device
from .serializers import SyncPushSerializer, SyncAckSerializer, DeviceRegisterSerializer

SUPPORTED_SCHEMA_VERSIONS = {1}


def _company_ids(user):
    if user.is_superuser:
        return None
    return Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)


def _require_company_access(user, company_id):
    ids = _company_ids(user)
    if ids is not None and str(company_id) not in set(str(x) for x in ids):
        raise PermissionDenied('No perteneces a esta empresa.')
    company = Company.objects.filter(id=company_id).first()
    if not company:
        raise ValidationError({'company': 'Empresa inválida.'})
    return company


def _hash_device_token(raw_token: str) -> str:
    return hashlib.sha256((raw_token or '').encode('utf-8')).hexdigest()


def _resolve_device(company, device_id, user=None, touch=False, request=None, require_token=False):
    if not device_id:
        return None
    # accept UUID device IDs; unknown UUID => error; non-UUID strings are treated as legacy source_node (no device record)
    try:
        import uuid as _uuid
        _uuid.UUID(str(device_id))
        is_uuid = True
    except Exception:
        is_uuid = False
    if not is_uuid:
        return None
    device = Device.objects.filter(id=device_id, company=company).first()
    if not device:
        raise ValidationError({'device_id': 'Dispositivo no registrado para esta empresa.'})
    if not device.is_active:
        raise PermissionDenied('Dispositivo revocado o inactivo.')
    # Device token enforcement: if device has a token_hash, require matching token.
    if device.token_hash:
        provided = ''
        if request is not None:
            provided = (request.headers.get('X-Device-Token') or '').strip()
        if not provided or _hash_device_token(provided) != device.token_hash:
            raise PermissionDenied('Credencial de dispositivo inválida o ausente.')
    elif require_token:
        raise PermissionDenied('Dispositivo sin credencial registrada.')
    if touch:
        update_fields = ['last_seen_at', 'updated_at']
        device.last_seen_at = timezone.now()
        if user and not device.registered_by_id:
            device.registered_by = user
            update_fields.append('registered_by')
        device.save(update_fields=update_fields)
    return device


def _payload_hash(payload):
    try:
        raw = json.dumps(payload or {}, sort_keys=True, separators=(',',':')).encode('utf-8')
    except Exception:
        raw = str(payload).encode('utf-8')
    return hashlib.sha256(raw).hexdigest()


class DeviceRegisterView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        s = DeviceRegisterSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        company = _require_company_access(request.user, str(v['company']))
        branch = None
        if v.get('branch'):
            branch = Branch.objects.filter(id=v['branch'], company=company).first()
            if not branch:
                raise ValidationError({'branch': 'Sucursal inválida para la empresa.'})
        raw_token = secrets.token_urlsafe(32)
        device = Device.objects.create(
            company=company, branch=branch, name=v['name'],
            app_version=v.get('app_version',''), registered_by=request.user,
            last_seen_at=timezone.now(), is_active=True,
            token_hash=_hash_device_token(raw_token),
            token_hint=raw_token[-6:],
        )
        return Response({
            'id': str(device.id),
            'company': str(company.id),
            'name': device.name,
            'is_active': device.is_active,
            'device_token': raw_token,  # returned once; store securely on device
            'token_hint': device.token_hint,
        }, status=status.HTTP_201_CREATED)

    def get(self, request):
        company_id = request.query_params.get('company') or request.headers.get('X-Company-Id')
        if not company_id:
            raise ValidationError({'company': 'Requerido.'})
        company = _require_company_access(request.user, company_id)
        qs = Device.objects.filter(company=company).order_by('-created_at')
        return Response({'results': [{'id': str(d.id), 'name': d.name, 'is_active': d.is_active, 'last_seen_at': d.last_seen_at, 'app_version': d.app_version} for d in qs]})


class SyncPushView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        s = SyncPushSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        company = _require_company_access(request.user, str(v['company']))
        device = _resolve_device(company, v.get('device_id'), user=request.user, touch=True, request=request)
        results = []
        for ev in v['events']:
            idem = (ev.get('idempotency_key') or '').strip()
            if not idem:
                results.append({'idempotency_key': idem, 'status': 'REJECTED', 'code': 'missing_idempotency_key'})
                continue
            schema_version = int(ev.get('schema_version') or 1)
            if schema_version not in SUPPORTED_SCHEMA_VERSIONS:
                results.append({'idempotency_key': idem, 'status': 'REJECTED', 'code': 'unsupported_schema_version'})
                continue
            payload = ev.get('payload') or {}
            ph = _payload_hash(payload)
            defaults = {
                'device': device,
                'source_node': str(device.id) if device else '',
                'event_type': ev['event_type'][:64],
                'schema_version': schema_version,
                'entity_type': ev.get('entity_type', '')[:64],
                'entity_id': str(ev.get('entity_id', ''))[:64],
                'payload': payload,
                'payload_hash': ph,
                'status': SyncInbox.STATUS_PROCESSED,
            }
            with transaction.atomic():
                obj, created = SyncInbox.objects.get_or_create(
                    company=company, idempotency_key=idem, defaults=defaults
                )
                if not created:
                    if obj.event_type != defaults['event_type'] or obj.entity_type != defaults['entity_type'] or str(obj.entity_id) != defaults['entity_id']:
                        results.append({'idempotency_key': idem, 'status': 'REJECTED', 'code': 'idempotency_conflict'})
                    elif obj.payload_hash and obj.payload_hash != ph:
                        results.append({'idempotency_key': idem, 'status': 'REJECTED', 'code': 'payload_conflict'})
                    else:
                        results.append({'idempotency_key': idem, 'status': 'DUPLICATE', 'code': 'duplicate', 'server_event_id': str(obj.id)})
                else:
                    results.append({'idempotency_key': idem, 'status': 'ACK', 'code': 'accepted', 'server_event_id': str(obj.id)})
        return Response({'company': str(company.id), 'device_id': str(device.id) if device else None, 'results': results})


import base64


def _encode_cursor(created_at, obj_id):
    raw = f"{created_at.isoformat()}|{obj_id}"
    return base64.urlsafe_b64encode(raw.encode('utf-8')).decode('ascii').rstrip('=')


def _decode_cursor(cursor):
    if not cursor:
        return None, None
    # composite cursor: base64url("<iso>|<uuid>")
    try:
        padded = cursor + '=' * (-len(cursor) % 4)
        raw = base64.urlsafe_b64decode(padded.encode('ascii')).decode('utf-8')
        if '|' in raw:
            ts, obj_id = raw.rsplit('|', 1)
            return ts, obj_id
    except Exception:
        pass
    # legacy cursor: ISO timestamp only (or raw composite)
    if '|' in cursor:
        ts, obj_id = cursor.rsplit('|', 1)
        return ts, obj_id
    return cursor, None


class SyncPullView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        company_id = request.query_params.get('company') or request.headers.get('X-Company-Id')
        if not company_id:
            raise ValidationError({'company': 'Requerido.'})
        company = _require_company_access(request.user, company_id)
        device = _resolve_device(company, request.query_params.get('device_id'), user=request.user, touch=True, request=request)
        try:
            limit = min(max(int(request.query_params.get('limit', '100')), 1), 500)
        except Exception:
            limit = 100
        qs = SyncOutbox.objects.filter(company=company, status=SyncOutbox.STATUS_PENDING).order_by('created_at', 'id')
        cursor = request.query_params.get('cursor')
        if cursor:
            ts, obj_id = _decode_cursor(cursor)
            if ts and obj_id:
                from django.db.models import Q
                qs = qs.filter(Q(created_at__gt=ts) | Q(created_at=ts, id__gt=obj_id))
            elif ts:
                qs = qs.filter(created_at__gt=ts)
        items = list(qs[:limit])
        next_cursor = _encode_cursor(items[-1].created_at, items[-1].id) if items else cursor
        return Response({
            'company': str(company.id),
            'device_id': str(device.id) if device else None,
            'next_cursor': next_cursor,
            'cursor_type': 'created_at|id',
            'events': [
                {
                    'id': str(o.id),
                    'entity_type': o.entity_type,
                    'entity_id': o.entity_id,
                    'event_type': o.event_type,
                    'schema_version': o.schema_version,
                    'payload': o.payload,
                    'payload_hash': o.payload_hash,
                    'idempotency_key': o.idempotency_key,
                    'occurred_at': o.occurred_at.isoformat() if o.occurred_at else None,
                    'created_at': o.created_at.isoformat(),
                    'status': o.status,
                } for o in items
            ]
        })


class SyncAckView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        s = SyncAckSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        company = _require_company_access(request.user, str(v['company']))
        device = _resolve_device(company, v.get('device_id'), user=request.user, touch=True, request=request)
        now = timezone.now()
        qs = SyncOutbox.objects.filter(company=company, id__in=v['ids'], status=SyncOutbox.STATUS_PENDING)
        updated = qs.update(status=SyncOutbox.STATUS_SENT, sent_at=now, last_attempt_at=now)
        return Response({'company': str(company.id), 'device_id': str(device.id) if device else None, 'acked': updated})


class SyncStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        company_id = request.query_params.get('company') or request.headers.get('X-Company-Id')
        if not company_id:
            raise ValidationError({'company': 'Requerido.'})
        company = _require_company_access(request.user, company_id)
        device = _resolve_device(company, request.query_params.get('device_id'), user=request.user, touch=True, request=request)
        pending = SyncOutbox.objects.filter(company=company, status=SyncOutbox.STATUS_PENDING).count()
        failed = SyncOutbox.objects.filter(company=company, status=SyncOutbox.STATUS_FAILED).count()
        sent = SyncOutbox.objects.filter(company=company, status=SyncOutbox.STATUS_SENT).count()
        blocked = SyncOutbox.objects.filter(company=company, status=SyncOutbox.STATUS_BLOCKED).count()
        inbox = SyncInbox.objects.filter(company=company).count()
        last_sent = SyncOutbox.objects.filter(company=company, status=SyncOutbox.STATUS_SENT).order_by('-sent_at').values_list('sent_at', flat=True).first()
        last_error = SyncOutbox.objects.filter(company=company, status=SyncOutbox.STATUS_FAILED).order_by('-last_attempt_at').values_list('last_error', flat=True).first()
        return Response({
            'company': str(company.id),
            'device_id': str(device.id) if device else None,
            'outbox': {'pending': pending, 'failed': failed, 'sent': sent, 'blocked': blocked},
            'inbox': {'total': inbox},
            'last_sent_at': last_sent,
            'last_error': last_error or '',
        })
