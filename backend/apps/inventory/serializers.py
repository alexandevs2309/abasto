from rest_framework import serializers
from .models import InventoryMovement


class InventoryMovementSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source='product.sku', read_only=True)
    product_name = serializers.CharField(source='product.name', read_only=True)
    created_by_username = serializers.CharField(source='created_by.username', read_only=True, default=None)
    branch_name = serializers.CharField(source='branch.name', read_only=True)

    class Meta:
        model = InventoryMovement
        fields = [
            'id', 'company', 'branch', 'branch_name', 'product', 'product_sku', 'product_name',
            'movement_type', 'quantity', 'unit_cost', 'reference_type', 'reference_id',
            'note', 'created_by', 'created_by_username', 'idempotency_key', 'created_at',
        ]
        read_only_fields = fields

    def to_representation(self, instance):
        data = super().to_representation(instance)
        req = self.context.get('request')
        user = getattr(req, 'user', None)
        company_id = getattr(instance, 'company_id', None)
        if user and company_id and not getattr(user, 'is_superuser', False):
            from apps.core.permissions import user_has_capability
            if not user_has_capability(user, company_id, 'view_costs'):
                data['unit_cost'] = None
        return data


class ManualInventoryMovementCreateSerializer(serializers.Serializer):
    company = serializers.UUIDField()
    branch = serializers.UUIDField()
    product = serializers.UUIDField()
    movement_type = serializers.ChoiceField(choices=['IN', 'OUT', 'ADJUSTMENT'])
    quantity = serializers.DecimalField(max_digits=12, decimal_places=3)
    note = serializers.CharField(required=False, allow_blank=True, default='')
    reference_type = serializers.CharField(required=False, allow_blank=True, default='MANUAL')
    reference_id = serializers.CharField(required=False, allow_blank=True, default='')
    idempotency_key = serializers.CharField(max_length=96)
