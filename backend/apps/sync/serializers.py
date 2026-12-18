from rest_framework import serializers


class SyncPushEventSerializer(serializers.Serializer):
    event_id = serializers.CharField(required=False, allow_blank=True, max_length=64)
    event_type = serializers.CharField(max_length=64)
    entity_type = serializers.CharField(max_length=64)
    entity_id = serializers.CharField(max_length=64)
    idempotency_key = serializers.CharField(max_length=96)
    payload = serializers.JSONField(required=False)
    source_node = serializers.CharField(required=False, allow_blank=True, max_length=64)
    schema_version = serializers.IntegerField(required=False, min_value=1)


class SyncPushSerializer(serializers.Serializer):
    company = serializers.UUIDField()
    device_id = serializers.CharField(required=False, allow_blank=True, max_length=64)
    events = SyncPushEventSerializer(many=True)


class SyncAckSerializer(serializers.Serializer):
    company = serializers.UUIDField()
    ids = serializers.ListField(child=serializers.UUIDField(), allow_empty=False)
