from django.conf import settings
from django.db import models
from apps.core.models import UUIDModel


class AuditLog(UUIDModel):
    """Registro de auditoría (append-only lógico). No editar/borrar en operación normal."""

    company = models.ForeignKey(
        "tenancy.Company", on_delete=models.PROTECT, null=True, blank=True, related_name="audit_logs"
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="audit_logs"
    )
    action = models.CharField(max_length=100)
    entity_type = models.CharField(max_length=100)
    entity_id = models.CharField(max_length=64)
    before_json = models.JSONField(null=True, blank=True)
    after_json = models.JSONField(null=True, blank=True)
    correlation_id = models.CharField(max_length=64, blank=True)
    source = models.CharField(max_length=32, default="api")  # api|desktop|sync|system
    occurred_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["company", "occurred_at"]),
            models.Index(fields=["entity_type", "entity_id"]),
            models.Index(fields=["action"]),
        ]
        ordering = ["-occurred_at"]

    def __str__(self) -> str:
        return f"{self.action}:{self.entity_type}:{self.entity_id}"
