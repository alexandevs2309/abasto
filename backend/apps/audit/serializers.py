from rest_framework import serializers
from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    actor_username = serializers.CharField(source="actor.username", read_only=True)

    class Meta:
        model = AuditLog
        fields = [
            "id", "company", "actor", "actor_username", "action", "entity_type", "entity_id",
            "before_json", "after_json", "correlation_id", "source", "occurred_at",
        ]
        read_only_fields = fields
