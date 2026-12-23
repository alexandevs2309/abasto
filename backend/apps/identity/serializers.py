from rest_framework import serializers
from .models import User, Membership


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "phone", "is_active"]
        read_only_fields = ["id"]


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "phone", "is_active", "password"]
        read_only_fields = ["id"]

    def create(self, validated_data):
        password = validated_data.pop('password')
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class MembershipSerializer(serializers.ModelSerializer):
    class Meta:
        model = Membership
        fields = ["id", "user", "company", "branch", "role", "is_active", "default_cash_register", "capability_overrides", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        company = attrs.get('company') or getattr(self.instance, 'company', None)
        branch = attrs.get('branch') if 'branch' in attrs else getattr(self.instance, 'branch', None)
        default_cash_register = attrs.get('default_cash_register') if 'default_cash_register' in attrs else getattr(self.instance, 'default_cash_register', None)
        if branch and company and str(branch.company_id) != str(company.id):
            raise serializers.ValidationError({'branch': 'La sucursal no pertenece a la empresa seleccionada.'})
        if default_cash_register and company and str(default_cash_register.company_id) != str(company.id):
            raise serializers.ValidationError({'default_cash_register': 'La caja no pertenece a la empresa seleccionada.'})
        if default_cash_register and branch and str(default_cash_register.branch_id) != str(branch.id):
            raise serializers.ValidationError({'default_cash_register': 'La caja no pertenece a la sucursal seleccionada.'})
        return attrs
