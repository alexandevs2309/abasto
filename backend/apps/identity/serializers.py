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
        fields = ["id", "user", "company", "branch", "role", "is_active", "capability_overrides", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        company = attrs.get('company') or getattr(self.instance, 'company', None)
        branch = attrs.get('branch') if 'branch' in attrs else getattr(self.instance, 'branch', None)
        if branch and company and str(branch.company_id) != str(company.id):
            raise serializers.ValidationError({'branch': 'La sucursal no pertenece a la empresa seleccionada.'})
        return attrs
