from rest_framework import serializers
from .models import Customer, CustomerLedgerEntry


class CustomerSerializer(serializers.ModelSerializer):
    balance = serializers.SerializerMethodField()

    class Meta:
        model = Customer
        fields = ['id', 'company', 'name', 'phone', 'address', 'credit_limit', 'is_active', 'balance', 'created_at']
        read_only_fields = ['id', 'created_at', 'balance']

    def get_balance(self, obj):
        # annotate preferred; fallback simple
        bal = getattr(obj, 'balance_amount', None)
        if bal is not None:
            return str(bal)
        from django.db.models import Sum, Case, When, DecimalField
        agg = obj.ledger_entries.aggregate(
            deb=Sum(Case(When(entry_type=CustomerLedgerEntry.TYPE_DEBIT, then='amount'), default=0, output_field=DecimalField(max_digits=12, decimal_places=2))),
            cre=Sum(Case(When(entry_type=CustomerLedgerEntry.TYPE_CREDIT, then='amount'), default=0, output_field=DecimalField(max_digits=12, decimal_places=2))),
        )
        return str((agg['deb'] or 0) - (agg['cre'] or 0))


class CustomerLedgerEntrySerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    class Meta:
        model = CustomerLedgerEntry
        fields = ['id','company','customer','customer_name','entry_type','amount','reference_type','reference_id','note','created_by','idempotency_key','created_at']
        read_only_fields = fields


class CustomerPaymentSerializer(serializers.Serializer):
    customer = serializers.UUIDField()
    amount = serializers.DecimalField(max_digits=12, decimal_places=2)
    note = serializers.CharField(required=False, allow_blank=True, default='')
    reference_type = serializers.CharField(required=False, allow_blank=True, default='PAYMENT')
    reference_id = serializers.CharField(required=False, allow_blank=True, default='')
    cash_session = serializers.UUIDField(required=False, allow_null=True, default=None)
    idempotency_key = serializers.CharField(max_length=96)
