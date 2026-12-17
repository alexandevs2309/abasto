from django.db import models
from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied
from .models import Category, Product
from .serializers import CategorySerializer, ProductSerializer
from apps.identity.models import Membership
from apps.core.audit import AuditModelViewSetMixin
from apps.core.permissions import user_has_company_role, MANAGE_ROLES, BRANCH_WRITE_ROLES


class CategoryViewSet(AuditModelViewSetMixin, viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    audit_entity_type = 'Category'

    def get_queryset(self):
        user = self.request.user
        qs = Category.objects.select_related('company').all()
        if user.is_superuser:
            return qs
        company_ids = Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)
        return qs.filter(company_id__in=company_ids)

    def perform_create(self, serializer):
        company = serializer.validated_data['company']
        if not user_has_company_role(self.request.user, company.id, BRANCH_WRITE_ROLES):
            raise PermissionDenied('No tienes rol para crear categorías.')
        super().perform_create(serializer)

    def perform_update(self, serializer):
        company = self.get_object().company
        if not user_has_company_role(self.request.user, company.id, BRANCH_WRITE_ROLES):
            raise PermissionDenied('No tienes rol para actualizar categorías.')
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        if not user_has_company_role(self.request.user, instance.company_id, MANAGE_ROLES):
            raise PermissionDenied('No tienes rol para eliminar categorías.')
        super().perform_destroy(instance)


class ProductViewSet(AuditModelViewSetMixin, viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    audit_entity_type = 'Product'

    def get_queryset(self):
        user = self.request.user
        qs = Product.objects.select_related('company', 'category').all()
        company_id = self.request.query_params.get('company')
        if company_id:
            qs = qs.filter(company_id=company_id)
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(models.Q(name__icontains=search) | models.Q(sku__icontains=search) | models.Q(barcode__icontains=search))
        if user.is_superuser:
            return qs
        company_ids = Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)
        return qs.filter(company_id__in=company_ids)

    def perform_create(self, serializer):
        company = serializer.validated_data['company']
        if not user_has_company_role(self.request.user, company.id, BRANCH_WRITE_ROLES):
            raise PermissionDenied('No tienes rol para crear productos.')
        super().perform_create(serializer)

    def perform_update(self, serializer):
        company = self.get_object().company
        if not user_has_company_role(self.request.user, company.id, BRANCH_WRITE_ROLES):
            raise PermissionDenied('No tienes rol para actualizar productos.')
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        if not user_has_company_role(self.request.user, instance.company_id, MANAGE_ROLES):
            raise PermissionDenied('No tienes rol para eliminar productos.')
        super().perform_destroy(instance)
