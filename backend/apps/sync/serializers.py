from rest_framework import serializers


class DeviceRegisterSerializer(serializers.Serializer):
    company = serializers.UUIDField()
    branch = serializers.UUIDField(required=False, allow_null=True)
    name = serializers.CharField(max_length=120)
    app_version = serializers.CharField(max_length=32, required=False, allow_blank=True, default='')


class SyncPushEventSerializer(serializers.Serializer):
    event_id = serializers.CharField(required=False, allow_blank=True, max_length=64)
    event_type = serializers.CharField(max_length=64)
    entity_type = serializers.CharField(max_length=64)
    entity_id = serializers.CharField(max_length=64)
    idempotency_key = serializers.CharField(max_length=96)
    schema_version = serializers.IntegerField(required=False, min_value=1, default=1)
    occurred_at = serializers.DateTimeField(required=False)
    payload = serializers.JSONField(required=False)


class SyncPushSerializer(serializers.Serializer):
    company = serializers.UUIDField()
    device_id = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=64)
    events = SyncPushEventSerializer(many=True)


class SyncAckSerializer(serializers.Serializer):
    company = serializers.UUIDField()
    device_id = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=64)
    ids = serializers.ListField(child=serializers.UUIDField(), allow_empty=False)
