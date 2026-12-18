import hashlib
import json
from django.db import IntegrityError
from django.utils import timezone
from .models import SyncOutbox


def _payload_hash(payload):
    try:
        raw = json.dumps(payload or {}, sort_keys=True, separators=(',',':')).encode('utf-8')
    except Exception:
        raw = str(payload).encode('utf-8')
    return hashlib.sha256(raw).hexdigest()


def enqueue_outbox(*, company, branch=None, device=None, entity_type: str, entity_id: str, event_type: str, payload: dict, idempotency_key: str, schema_version: int = 1):
    """Idempotent outbox enqueue. Safe to call multiple times."""
    ph = _payload_hash(payload)
    defaults = {
        'branch': branch,
        'device': device,
        'entity_type': entity_type,
        'entity_id': str(entity_id),
        'event_type': event_type,
        'schema_version': schema_version,
        'payload': payload or {},
        'payload_hash': ph,
        'occurred_at': timezone.now(),
    }
    try:
        obj, created = SyncOutbox.objects.get_or_create(
            company=company,
            idempotency_key=idempotency_key,
            defaults=defaults,
        )
        return obj, created
    except IntegrityError:
        obj = SyncOutbox.objects.filter(company=company, idempotency_key=idempotency_key).first()
        return obj, False
