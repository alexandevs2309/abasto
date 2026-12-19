from django.utils.dateparse import parse_datetime, parse_date
from django.db.models import Q
from rest_framework import viewsets, status
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.identity.models import Membership
from apps.core.permissions import user_has_company_role, BRANCH_WRITE_ROLES
from apps.core.capability import require_capability
from apps.tenancy.models import Company, Branch
from apps.catalog.models import Product
from .models import InventoryMovement
from .serializers import InventoryMovementSerializer, ManualInventoryMovementCreateSerializer
from .services import create_manual_movement


def _company_ids(user):
    if user.is_superuser:
        return None
    return Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)


class InventoryMovementViewSet(viewsets.ModelViewSet):
    serializer_class = InventoryMovementSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        qs = InventoryMovement.objects.select_related('company', 'branch', 'product', 'created_by').all().order_by('-created_at')
        ids = _company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)

        params = self.request.query_params
        company = (params.get('company') or self.request.headers.get('X-Company-Id'))
        branch = params.get('branch')
        product = params.get('product')
        sku = params.get('sku')
        movement_type = params.get('movement_type')
        created_by = params.get('created_by')
        reference_type = params.get('reference_type')
        reference_id = params.get('reference_id')
        date_from = params.get('date_from')
        date_to = params.get('date_to')

        if company:
            qs = qs.filter(company_id=company)
        if branch:
            qs = qs.filter(branch_id=branch)
        if product:
            qs = qs.filter(product_id=product)
        if sku:
            qs = qs.filter(product__sku__icontains=sku)
        if movement_type:
            qs = qs.filter(movement_type=movement_type)
        if created_by:
            qs = qs.filter(created_by_id=created_by)
        if reference_type:
            qs = qs.filter(reference_type=reference_type)
        if reference_id:
            qs = qs.filter(reference_id=reference_id)
        if date_from:
            d = parse_date(date_from) or parse_datetime(date_from)
            if d:
                qs = qs.filter(created_at__date__gte=d.date() if hasattr(d, 'date') and not hasattr(d, 'hour') else d)
        if date_to:
            d = parse_date(date_to) or parse_datetime(date_to)
            if d:
                # inclusive end date
                if hasattr(d, 'hour'):
                    qs = qs.filter(created_at__lte=d)
                else:
                    qs = qs.filter(created_at__date__lte=d)
        company = (params.get('company') or self.request.headers.get('X-Company-Id'))
        if ids is not None and company:
            from apps.core.permissions import scoped_branch_ids
            b = scoped_branch_ids(self.request.user, company)
            if b is not None:
                qs = qs.filter(branch_id__in=b)
        return qs

    def create(self, request, *args, **kwargs):
        s = ManualInventoryMovementCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data

        company = Company.objects.filter(id=v['company']).first()
        branch = Branch.objects.filter(id=v['branch']).first()
        product = Product.objects.filter(id=v['product']).first()
        if not company or not branch or not product:
            raise ValidationError({'detail': 'Empresa/sucursal/producto inválido.'})

        user = request.user
        # scope validation before permission details
        if branch.company_id != company.id or product.company_id != company.id:
            raise ValidationError({'detail': 'Sucursal/producto no pertenece a la empresa.'})
        if not user.is_superuser:
            from apps.core.permissions import enforce_branch_scope
            enforce_branch_scope(user, company.id, branch.id)
        require_capability(user, company.id, 'manage_inventory')

        movement, product_locked = create_manual_movement(
            user=user,
            company=company,
            branch=branch,
            product=product,
            movement_type=v['movement_type'],
            quantity=v['quantity'],
            note=v.get('note', ''),
            reference_type=v.get('reference_type', 'MANUAL'),
            reference_id=v.get('reference_id', ''),
            idempotency_key=v['idempotency_key'],
        )
        data = InventoryMovementSerializer(movement).data
        data['resulting_stock'] = str(product_locked.stock_qty)
        return Response(data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        raise PermissionDenied('Los movimientos de inventario son inmutables.')

    def partial_update(self, request, *args, **kwargs):
        raise PermissionDenied('Los movimientos de inventario son inmutables.')

    def destroy(self, request, *args, **kwargs):
        raise PermissionDenied('Los movimientos de inventario no se eliminan.')
