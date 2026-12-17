import uuid
from django.db import models


class TimeStampedModel(models.Model):
    """Base abstracta: timestamps UTC automáticos."""

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class UUIDModel(models.Model):
    """Base abstracta: ID UUID global (idempotencia/sync friendly)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    class Meta:
        abstract = True


class TenantScopedModel(models.Model):
    """Base abstracta: scope multiempresa obligatorio.

    NOTA: company_id se agregará como FK en Fase 1 cuando exista el modelo Company.
    Por ahora se define el contrato arquitectónico; no usar en producción.
    """

    company_id = models.UUIDField(db_index=True, null=True, blank=True)

    class Meta:
        abstract = True
