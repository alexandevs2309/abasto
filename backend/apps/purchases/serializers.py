from rest_framework import serializers
from apps.catalog.models import Product
from apps.tenancy.models import Branch
from .models import Supplier, PurchaseOrder, PurchaseOrderLine, GoodsReceipt, GoodsReceiptLine


class SupplierSerializer(serializers.ModelSerializer):
    class Meta:
        model = Supplier
        fields = ['id','company','name','tax_id','contact_name','phone','email','address','city','notes','payment_terms_days','is_active','created_at','updated_at']
        read_only_fields = ['id','created_at','updated_at']


class PurchaseOrderLineSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_sku = serializers.CharField(source='product.sku', read_only=True)

    class Meta:
        model = PurchaseOrderLine
        fields = ['id','product','product_name','product_sku','qty_ordered','qty_received','unit_cost','line_total']


    def to_representation(self, instance):
        data = super().to_representation(instance)
        req = self.context.get('request')
        user = getattr(req, 'user', None)
        # resolve company_id
        company_id = getattr(instance, 'company_id', None)
        if company_id is None:
            order = getattr(instance, 'order', None)
            receipt = getattr(instance, 'receipt', None)
            company_id = getattr(order, 'company_id', None) or getattr(receipt, 'company_id', None)
        if user and company_id and not getattr(user, 'is_superuser', False):
            from apps.core.permissions import user_has_capability
            if not user_has_capability(user, company_id, 'view_costs'):
                data['unit_cost'] = None
        return data

class PurchaseOrderSerializer(serializers.ModelSerializer):
    supplier_name = serializers.CharField(source='supplier.name', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    lines = PurchaseOrderLineSerializer(many=True, read_only=True)

    class Meta:
        model = PurchaseOrder
        fields = ['id','company','branch','branch_name','supplier','supplier_name','order_number','status','expected_date','notes','subtotal','total','created_by','confirmed_at','cancelled_at','idempotency_key','created_at','updated_at','lines']
        read_only_fields = ['id','order_number','status','subtotal','total','created_by','confirmed_at','cancelled_at','created_at','updated_at']


class PurchaseOrderCreateLineSerializer(serializers.Serializer):
    product = serializers.UUIDField()
    qty_ordered = serializers.DecimalField(max_digits=12, decimal_places=3)
    unit_cost = serializers.DecimalField(max_digits=12, decimal_places=2, required=False)


class PurchaseOrderCreateSerializer(serializers.Serializer):
    company = serializers.UUIDField()
    branch = serializers.UUIDField()
    supplier = serializers.UUIDField()
    expected_date = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    idempotency_key = serializers.CharField(required=False, allow_blank=True, default='')
    lines = PurchaseOrderCreateLineSerializer(many=True)


class GoodsReceiptLineSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)

    class Meta:
        model = GoodsReceiptLine
        fields = ['id','purchase_order_line','product','product_name','qty_received','unit_cost']


    def to_representation(self, instance):
        data = super().to_representation(instance)
        req = self.context.get('request')
        user = getattr(req, 'user', None)
        # resolve company_id
        company_id = getattr(instance, 'company_id', None)
        if company_id is None:
            order = getattr(instance, 'order', None)
            receipt = getattr(instance, 'receipt', None)
            company_id = getattr(order, 'company_id', None) or getattr(receipt, 'company_id', None)
        if user and company_id and not getattr(user, 'is_superuser', False):
            from apps.core.permissions import user_has_capability
            if not user_has_capability(user, company_id, 'view_costs'):
                data['unit_cost'] = None
        return data

class GoodsReceiptSerializer(serializers.ModelSerializer):
    supplier_name = serializers.CharField(source='supplier.name', read_only=True)
    order_number = serializers.CharField(source='purchase_order.order_number', read_only=True)
    lines = GoodsReceiptLineSerializer(many=True, read_only=True)

    class Meta:
        model = GoodsReceipt
        fields = ['id','company','branch','supplier','supplier_name','purchase_order','order_number','receipt_number','status','notes','received_by','idempotency_key','created_at','updated_at','lines']
        read_only_fields = ['id','receipt_number','status','received_by','created_at','updated_at']


class GoodsReceiptCreateLineSerializer(serializers.Serializer):
    purchase_order_line = serializers.UUIDField()
    qty_received = serializers.DecimalField(max_digits=12, decimal_places=3)


class GoodsReceiptCreateSerializer(serializers.Serializer):
    idempotency_key = serializers.CharField()
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    lines = GoodsReceiptCreateLineSerializer(many=True)


class SupplierPayableEntrySerializer(serializers.Serializer):
    id = serializers.UUIDField()
    entry_type = serializers.CharField()
    amount = serializers.DecimalField(max_digits=12, decimal_places=2)
    reference_type = serializers.CharField()
    reference_id = serializers.CharField()
    note = serializers.CharField()
    created_at = serializers.DateTimeField()


class SupplierPayableSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    company = serializers.UUIDField()
    supplier = serializers.UUIDField()
    supplier_name = serializers.CharField(source='supplier.name')
    source_type = serializers.CharField()
    source_id = serializers.CharField()
    invoice_number = serializers.CharField()
    issue_date = serializers.DateField()
    due_date = serializers.DateField()
    total_amount = serializers.DecimalField(max_digits=12, decimal_places=2)
    balance = serializers.DecimalField(max_digits=12, decimal_places=2)
    status = serializers.CharField()
    notes = serializers.CharField()
    created_at = serializers.DateTimeField()


class SupplierPaymentCreateSerializer(serializers.Serializer):
    company = serializers.UUIDField()
    branch = serializers.UUIDField()
    supplier = serializers.UUIDField()
    amount = serializers.DecimalField(max_digits=12, decimal_places=2)
    method = serializers.ChoiceField(choices=['CASH','TRANSFER','CARD','OTHER'])
    idempotency_key = serializers.CharField()
    cash_session = serializers.UUIDField(required=False, allow_null=True)
    reference = serializers.CharField(required=False, allow_blank=True, default='')
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    allocations = serializers.ListField(child=serializers.DictField(), required=False, default=list)


class SupplierPaymentSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    company = serializers.UUIDField()
    branch = serializers.UUIDField()
    supplier = serializers.UUIDField()
    supplier_name = serializers.CharField(source='supplier.name')
    amount = serializers.DecimalField(max_digits=12, decimal_places=2)
    method = serializers.CharField()
    reference = serializers.CharField()
    status = serializers.CharField()
    created_at = serializers.DateTimeField()
