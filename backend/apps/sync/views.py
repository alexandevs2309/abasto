from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.identity.models import Membership
from apps.tenancy.models import Company
from .models import SyncInbox, SyncOutbox
from .serializers import SyncPushSerializer, SyncAckSerializer


def _company_ids(user):
    if user.is_superuser:
        return None
    return Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)


def _require_company_access(user, company_id):
    ids = _company_ids(user)
    if ids is not None and company_id not in set(str(x) for x in ids):
        raise PermissionDenied('No perteneces a esta empresa.')
    company = Company.objects.filter(id=company_id).first()
    if not company:
        raise ValidationError({'company': 'Empresa inválida.'})
    return company


class SyncPushView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        s = SyncPushSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        company = _require_company_access(request.user, str(v['company']))
        results = []
        for ev in v['events']:
            idem = (ev.get('idempotency_key') or '').strip()
            if not idem:
                results.append({'idempotency_key': idem, 'status': 'REJECTED', 'code': 'missing_idempotency_key'})
                continue
            defaults = {
                'source_node': (v.get('device_id') or ev.get('source_node') or '')[:64],
                'event_type': ev['event_type'][:64],
                'entity_type': ev.get('entity_type', '')[:64],
                'entity_id': str(ev.get('entity_id', ''))[:64],
                'payload': ev.get('payload') or {},
                'status': SyncInbox.STATUS_PROCESSED,
            }
            with transaction.atomic():
                obj, created = SyncInbox.objects.get_or_create(
                    company=company, idempotency_key=idem, defaults=defaults
                )
                if not created:
                    # duplicate: same key
                    if obj.event_type != defaults['event_type'] or obj.entity_type != defaults['entity_type'] or str(obj.entity_id) != defaults['entity_id']:
                        results.append({'idempotency_key': idem, 'status': 'REJECTED', 'code': 'idempotency_conflict'})
                    else:
                        results.append({'idempotency_key': idem, 'status': 'DUPLICATE', 'code': 'duplicate'})
                else:
                    results.append({'idempotency_key': idem, 'status': 'ACK', 'code': 'accepted'})
        return Response({'company': str(company.id), 'results': results})


class SyncPullView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        company_id = request.query_params.get('company')
        if not company_id:
            raise ValidationError({'company': 'Requerido.'})
        company = _require_company_access(request.user, company_id)
        try:
            limit = min(max(int(request.query_params.get('limit', '100')), 1), 500)
        except Exception:
            limit = 100
        qs = SyncOutbox.objects.filter(company=company, status=SyncOutbox.STATUS_PENDING).order_by('created_at')
        cursor = request.query_params.get('cursor')
        if cursor:
            qs = qs.filter(created_at__gt=cursor)
        items = list(qs[:limit])
        next_cursor = items[-1].created_at.isoformat() if items else cursor
        return Response({
            'company': str(company.id),
            'next_cursor': next_cursor,
            'events': [
                {
                    'id': str(o.id),
                    'entity_type': o.entity_type,
                    'entity_id': o.entity_id,
                    'event_type': o.event_type,
                    'payload': o.payload,
                    'idempotency_key': o.idempotency_key,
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
        now = timezone.now()
        qs = SyncOutbox.objects.filter(company=company, id__in=v['ids'], status=SyncOutbox.STATUS_PENDING)
        updated = qs.update(status=SyncOutbox.STATUS_SENT, sent_at=now)
        return Response({'company': str(company.id), 'acked': updated})
