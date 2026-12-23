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
from apps.core.capability import require_capability


class CategoryViewSet(AuditModelViewSetMixin, viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    audit_entity_type = 'Category'

    def get_queryset(self):
        user = self.request.user
        qs = Category.objects.select_related('company').all()
        company_id = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if user.is_superuser:
            return qs.filter(company_id=company_id) if company_id else qs
        company_ids = Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)
        if company_id and str(company_id) in [str(x) for x in company_ids]:
            company_ids = [company_id]
        return qs.filter(company_id__in=company_ids)

    def create(self, request, *args, **kwargs):
        company_id = request.data.get('company') or request.query_params.get('company') or request.headers.get('X-Company-Id')
        if company_id and not request.user.is_superuser:
            require_capability(request.user, company_id, 'manage_products')
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        company = serializer.validated_data['company']
        require_capability(self.request.user, company.id, 'manage_products')
        super().perform_create(serializer)

    def perform_update(self, serializer):
        company = self.get_object().company
        require_capability(self.request.user, company.id, 'manage_products')
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        require_capability(self.request.user, instance.company_id, 'manage_products')
        super().perform_destroy(instance)


class ProductViewSet(AuditModelViewSetMixin, viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    audit_entity_type = 'Product'

    def get_queryset(self):
        user = self.request.user
        qs = Product.objects.select_related('company', 'category').all()
        company_id = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if company_id:
            qs = qs.filter(company_id=company_id)
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(models.Q(name__icontains=search) | models.Q(sku__icontains=search) | models.Q(barcode__icontains=search))
        if user.is_superuser:
            return qs
        company_ids = Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)
        return qs.filter(company_id__in=company_ids)

    def create(self, request, *args, **kwargs):
        company_id = request.data.get('company') or request.query_params.get('company') or request.headers.get('X-Company-Id')
        if company_id and not request.user.is_superuser:
            require_capability(request.user, company_id, 'manage_products')
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        company = serializer.validated_data['company']
        require_capability(self.request.user, company.id, 'manage_products')
        super().perform_create(serializer)

    def perform_update(self, serializer):
        company = self.get_object().company
        require_capability(self.request.user, company.id, 'manage_products')
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        require_capability(self.request.user, instance.company_id, 'manage_products')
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
