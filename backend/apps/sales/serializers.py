from rest_framework import serializers
from .models import Sale, SaleLine, Payment


class SaleLineInputSerializer(serializers.Serializer):
    product = serializers.UUIDField()
    quantity = serializers.DecimalField(max_digits=12, decimal_places=3)
    discount_amount = serializers.DecimalField(max_digits=12, decimal_places=2, required=False, default=0)


class PaymentInputSerializer(serializers.Serializer):
    method = serializers.ChoiceField(choices=Payment.METHOD_CHOICES)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2)
    reference = serializers.CharField(required=False, allow_blank=True, default='')


class SaleConfirmSerializer(serializers.Serializer):
    company = serializers.UUIDField()
    branch = serializers.UUIDField()
    terminal = serializers.UUIDField()
    cash_session = serializers.UUIDField()
    customer = serializers.UUIDField(required=False, allow_null=True, default=None)
    idempotency_key = serializers.CharField(max_length=96)
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    lines = SaleLineInputSerializer(many=True)
    payments = PaymentInputSerializer(many=True)


class SaleLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = SaleLine
        fields = ['id', 'product', 'sku', 'product_name', 'quantity', 'unit_price', 'discount_amount', 'tax_rate', 'tax_amount', 'line_total']


class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = ['id', 'method', 'amount', 'reference', 'status', 'created_at']


class SaleSerializer(serializers.ModelSerializer):
    lines = SaleLineSerializer(many=True, read_only=True)
    payments = PaymentSerializer(many=True, read_only=True)

    customer_name = serializers.CharField(source='customer.name', read_only=True, default=None)
    class Meta:
        model = Sale
        fields = [
            'id', 'company', 'branch', 'terminal', 'cash_session', 'created_by', 'customer', 'customer_name', 'sale_number', 'status',
            'subtotal', 'discount_total', 'tax_total', 'total', 'amount_paid', 'change_amount', 'currency_code',
            'notes', 'confirmed_at', 'voided_at', 'idempotency_key', 'created_at', 'lines', 'payments'
        ]

from .models import SaleReturn, SaleReturnLine


class SaleReturnLineInputSerializer(serializers.Serializer):
    sale_line = serializers.UUIDField()
    quantity = serializers.DecimalField(max_digits=12, decimal_places=3)


class SaleReturnCreateSerializer(serializers.Serializer):
    idempotency_key = serializers.CharField(max_length=96)
    reason = serializers.CharField()
    refund_method = serializers.ChoiceField(choices=[('CASH','Cash'),('CARD','Card'),('TRANSFER','Transfer'),('OTHER','Other')])
    lines = SaleReturnLineInputSerializer(many=True)


class SaleReturnLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = SaleReturnLine
        fields = ['id','sale_line','product','quantity','refund_amount']


class SaleReturnSerializer(serializers.ModelSerializer):
    lines = SaleReturnLineSerializer(many=True, read_only=True)
    class Meta:
        model = SaleReturn
        fields = ['id','company','branch','sale','cash_session','created_by','reason','status','total_refund','idempotency_key','created_at','lines']
