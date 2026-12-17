import json
from apps.audit.services import log_action


def _json_safe(value):
    return json.loads(json.dumps(value, default=str))


class AuditModelViewSetMixin:
    """Audita mutaciones básicas. No usar para datos sensibles sin redacción."""

    audit_entity_type = None

    def _entity_type(self):
        return self.audit_entity_type or self.serializer_class.Meta.model.__name__

    def _company(self, instance):
        return getattr(instance, "company", None)

    def perform_create(self, serializer):
        super().perform_create(serializer)
        instance = serializer.instance
        log_action(
            actor=self.request.user,
            company=self._company(instance),
            action=f"{self._entity_type().lower()}.create",
            entity_type=self._entity_type(),
            entity_id=instance.pk,
            after=_json_safe(serializer.data),
        )

    def perform_update(self, serializer):
        instance = serializer.instance
        super().perform_update(serializer)
        log_action(
            actor=self.request.user,
            company=self._company(instance),
            action=f"{self._entity_type().lower()}.update",
            entity_type=self._entity_type(),
            entity_id=instance.pk,
            after=_json_safe(serializer.data),
        )

    def perform_destroy(self, instance):
        company = self._company(instance)
        entity_id = instance.pk
        entity_type = self._entity_type()
        super().perform_destroy(instance)
        log_action(
            actor=self.request.user,
            company=company,
            action=f"{entity_type.lower()}.delete",
            entity_type=entity_type,
            entity_id=entity_id,
        )
