from rest_framework import serializers
from .models import Company, Branch


class CompanySerializer(serializers.ModelSerializer):
    business_type = serializers.ChoiceField(
        choices=Company.BUSINESS_TYPE_CHOICES,
        required=False,
        allow_blank=True,
        help_text='Perfil comercial: colmado, minimarket, supermarket. Vacío = pendiente de clasificación (solo legado).'
    )

    class Meta:
        model = Company
        fields = ["id", "name", "legal_name", "tax_id", "country_code", "currency_code", "timezone", "business_type", "is_active", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        # Require business_type on creation for new companies.
        if self.instance is None:
            bt = attrs.get('business_type', '')
            if not bt:
                raise serializers.ValidationError({'business_type': 'Debes seleccionar el tipo de negocio (colmado, minimarket o supermarket).'})
        # On update, do not allow setting to invalid empty when explicitly provided as empty? allow keeping legacy empty only if already empty.
        if self.instance is not None and 'business_type' in attrs:
            bt = attrs.get('business_type', '')
            if not bt and self.instance.business_type:
                raise serializers.ValidationError({'business_type': 'No puedes dejar el tipo de negocio vacío una vez seleccionado.'})
        return attrs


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
