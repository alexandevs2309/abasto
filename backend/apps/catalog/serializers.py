from rest_framework import serializers
from .models import Category, Product


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ['id', 'company', 'name', 'is_active', 'created_at']
        read_only_fields = ['id', 'created_at']


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)

    class Meta:
        model = Product
        fields = [
            'id', 'company', 'category', 'category_name', 'sku', 'barcode', 'name', 'description',
            'sale_unit', 'purchase_unit', 'purchase_to_sale_factor', 'is_weighable', 'min_stock',
            'cost', 'price', 'tax_rate', 'stock_qty', 'track_inventory', 'is_active', 'created_at'
        ]
        read_only_fields = ['id', 'created_at', 'stock_qty']
