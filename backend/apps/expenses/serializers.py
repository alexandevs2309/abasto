from rest_framework import serializers
from .models import Expense, ExpenseCategory


class ExpenseCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ExpenseCategory
        fields = ['id', 'company', 'name', 'is_active', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']


class ExpenseSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True, default='')
    supplier_name = serializers.CharField(source='supplier.name', read_only=True, default='')
    branch_name = serializers.CharField(source='branch.name', read_only=True, default='')

    class Meta:
        model = Expense
        fields = ['id','company','branch','branch_name','category','category_name','supplier','supplier_name','description','amount','expense_date','status','payment_method','cash_session','reference','notes','idempotency_key','posted_at','voided_at','created_at']
        read_only_fields = ['id','status','posted_at','voided_at','created_at']


class ExpenseCreateSerializer(serializers.Serializer):
    company = serializers.UUIDField()
    branch = serializers.UUIDField()
    category = serializers.UUIDField(required=False, allow_null=True)
    supplier = serializers.UUIDField(required=False, allow_null=True)
    description = serializers.CharField()
    amount = serializers.DecimalField(max_digits=12, decimal_places=2)
    expense_date = serializers.DateField(required=False, allow_null=True)
    payment_method = serializers.ChoiceField(choices=['CASH','TRANSFER','CARD','OTHER'], default='CASH')
    cash_session = serializers.UUIDField(required=False, allow_null=True)
    reference = serializers.CharField(required=False, allow_blank=True, default='')
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    idempotency_key = serializers.CharField()
