from django.db import IntegrityError
from .models import SyncOutbox


def enqueue_outbox(*, company, branch=None, entity_type: str, entity_id: str, event_type: str, payload: dict, idempotency_key: str):
    """Idempotent outbox enqueue. Safe to call multiple times."""
    try:
        obj, created = SyncOutbox.objects.get_or_create(
            company=company,
            idempotency_key=idempotency_key,
            defaults={
                'branch': branch,
                'entity_type': entity_type,
                'entity_id': str(entity_id),
                'event_type': event_type,
                'payload': payload or {},
            }
        )
        return obj, created
    except IntegrityError:
        obj = SyncOutbox.objects.filter(company=company, idempotency_key=idempotency_key).first()
        return obj, False
