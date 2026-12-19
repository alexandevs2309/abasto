from rest_framework import serializers
from .models import Category, Product


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ['id', 'company', 'name', 'is_active', 'created_at']
        read_only_fields = ['id', 'created_at']


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    remove_image = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = Product
        fields = [
            'id', 'company', 'category', 'category_name', 'sku', 'barcode', 'name', 'description', 'image', 'remove_image',
            'sale_unit', 'purchase_unit', 'purchase_to_sale_factor', 'is_weighable', 'min_stock',
            'cost', 'price', 'tax_rate', 'stock_qty', 'track_inventory', 'is_active', 'created_at'
        ]
        read_only_fields = ['id', 'created_at', 'stock_qty']

    def to_representation(self, instance):
        data = super().to_representation(instance)
        req = self.context.get('request')
        user = getattr(req, 'user', None)
        company_id = getattr(instance, 'company_id', None)
        if user and company_id and not getattr(user, 'is_superuser', False):
            from apps.core.permissions import user_has_capability
            if not user_has_capability(user, company_id, 'view_costs'):
                data['cost'] = None
        return data

    def validate_image(self, value):
        if not value:
            return value
        max_mb = 2
        if value.size > max_mb * 1024 * 1024:
            raise serializers.ValidationError(f'La imagen no debe superar {max_mb}MB.')
        content_type = getattr(value, 'content_type', '')
        allowed = {'image/jpeg', 'image/png', 'image/webp'}
        if content_type and content_type not in allowed:
            raise serializers.ValidationError('Formato no permitido. Usa JPG, PNG o WEBP.')
        return value

    def update(self, instance, validated_data):
        remove_image = validated_data.pop('remove_image', False)
        if remove_image and not validated_data.get('image'):
            instance.image = None
        return super().update(instance, validated_data)

    def create(self, validated_data):
        validated_data.pop('remove_image', False)
        return super().create(validated_data)
