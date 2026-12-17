from typing import Any
from .models import AuditLog


def log_action(*, actor=None, company=None, action: str, entity_type: str, entity_id: str, before=None, after=None, correlation_id: str = "", source: str = "api") -> AuditLog:
    return AuditLog.objects.create(
        actor=actor if getattr(actor, "is_authenticated", False) else None,
        company=company,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        before_json=before,
        after_json=after,
        correlation_id=correlation_id or "",
        source=source,
    )
