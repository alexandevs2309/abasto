from rest_framework import serializers
from .models import Terminal, CashRegister, CashSession, CashMovement


class TerminalSerializer(serializers.ModelSerializer):
    class Meta:
        model = Terminal
        fields = ['id', 'company', 'branch', 'code', 'name', 'is_active', 'created_at']
        read_only_fields = ['id', 'created_at']


class CashRegisterSerializer(serializers.ModelSerializer):
    class Meta:
        model = CashRegister
        fields = ['id', 'company', 'branch', 'terminal', 'name', 'is_active', 'created_at']
        read_only_fields = ['id', 'created_at']


class CashMovementSerializer(serializers.ModelSerializer):
    class Meta:
        model = CashMovement
        fields = ['id', 'company', 'branch', 'session', 'movement_type', 'amount', 'reason', 'reference_type', 'reference_id', 'created_at']
        read_only_fields = ['id', 'created_at', 'reference_type', 'reference_id']


class CashSessionSerializer(serializers.ModelSerializer):
    opened_by_name = serializers.CharField(source='opened_by.username', read_only=True, default='')
    closed_by_name = serializers.CharField(source='closed_by.username', read_only=True, default='')
    class Meta:
        model = CashSession
        fields = [
            'id', 'company', 'branch', 'cash_register', 'opened_by', 'opened_by_name', 'closed_by', 'closed_by_name', 'status',
            'opening_amount', 'expected_amount', 'counted_amount', 'difference_amount',
            'opened_at', 'closed_at', 'note', 'count_breakdown'
        ]
        read_only_fields = ['id', 'opened_by', 'opened_by_name', 'closed_by', 'closed_by_name', 'status', 'expected_amount', 'counted_amount', 'difference_amount', 'opened_at', 'closed_at', 'count_breakdown']


class OpenCashSessionSerializer(serializers.Serializer):
    cash_register = serializers.UUIDField()
    opening_amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)
    note = serializers.CharField(required=False, allow_blank=True, default='')


class CloseCashSessionSerializer(serializers.Serializer):
    counted_amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False)
    note = serializers.CharField(required=False, allow_blank=True, default='')
    denominations = serializers.JSONField(required=False)
