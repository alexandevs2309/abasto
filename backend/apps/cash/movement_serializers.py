from rest_framework import serializers
from .models import CashMovement


class CashMovementReadSerializer(serializers.ModelSerializer):
    created_by_username = serializers.CharField(source='created_by.username', read_only=True, default=None)
    session_status = serializers.CharField(source='session.status', read_only=True)

    class Meta:
        model = CashMovement
        fields = [
            'id', 'company', 'branch', 'session', 'session_status', 'movement_type', 'amount',
            'reason', 'reference_type', 'reference_id', 'created_by', 'created_by_username',
            'idempotency_key', 'created_at'
        ]
        read_only_fields = fields

class ManualCashMovementCreateSerializer(serializers.Serializer):
    session = serializers.UUIDField()
    movement_type = serializers.ChoiceField(choices=['IN', 'OUT'])
    amount = serializers.DecimalField(max_digits=12, decimal_places=2)
    reason = serializers.CharField(max_length=255)
    reference_type = serializers.CharField(required=False, allow_blank=True, default='MANUAL')
    reference_id = serializers.CharField(required=False, allow_blank=True, default='')
    idempotency_key = serializers.CharField(max_length=96)
