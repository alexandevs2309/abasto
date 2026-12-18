from django.db import models
from django.db.models import Sum
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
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

    @action(detail=False, methods=['get'], url_path='top-sold')
    def top_sold(self, request):
        qs = self.get_queryset().filter(is_active=True)
        qs = qs.annotate(
            sold_qty=models.functions.Coalesce(
                Sum('sale_lines__quantity', filter=models.Q(sale_lines__sale__status='CONFIRMED')),
                models.Value(0),
                output_field=models.DecimalField(max_digits=14, decimal_places=3),
            )
        ).order_by('-sold_qty', 'name')[:20]
        data = ProductSerializer(qs, many=True, context={'request': request}).data
        return Response({'results': data})
