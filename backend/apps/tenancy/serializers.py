from rest_framework import serializers
from .models import Company, Branch


class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        fields = ["id", "name", "legal_name", "tax_id", "country_code", "currency_code", "timezone", "is_active", "created_at"]
        read_only_fields = ["id", "created_at"]


class BranchSerializer(serializers.ModelSerializer):
    class Meta:
        model = Branch
        fields = ["id", "company", "code", "name", "address", "is_active", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_company(self, value):
        # Evita mover sucursal entre empresas por update.
        if self.instance and self.instance.company_id != value.id:
            raise serializers.ValidationError("No se puede cambiar la empresa de una sucursal.")
        return value
