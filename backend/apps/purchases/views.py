from rest_framework import mixins, viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError
from django.shortcuts import get_object_or_404

from apps.identity.models import Membership
from apps.tenancy.models import Company, Branch
from apps.catalog.models import Product
from apps.core.capability import require_capability
from .models import Supplier, PurchaseOrder, GoodsReceipt
from .serializers import (
    SupplierSerializer, PurchaseOrderSerializer, PurchaseOrderCreateSerializer,
    GoodsReceiptSerializer, GoodsReceiptCreateSerializer,
    SupplierPayableSerializer, SupplierPaymentCreateSerializer, SupplierPaymentSerializer,
)
from .services import create_purchase_order, confirm_purchase_order, cancel_purchase_order, receive_purchase_order, create_supplier_payment, void_supplier_payment, supplier_debt_summary, _payable_balance


def _scoped_company_ids(user):
    if user.is_superuser:
        return None
    return Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)


class SupplierViewSet(viewsets.ModelViewSet):
    serializer_class = SupplierSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Supplier.objects.all().order_by('name')
        ids = _scoped_company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)
        company = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if company:
            qs = qs.filter(company_id=company)
        q = (self.request.query_params.get('q') or '').strip()
        if q:
            from django.db.models import Q
            qs = qs.filter(Q(name__icontains=q) | Q(tax_id__icontains=q) | Q(contact_name__icontains=q))
        active = self.request.query_params.get('is_active')
        if active in {'true','false'}:
            qs = qs.filter(is_active=(active == 'true'))
        return qs

    def perform_create(self, serializer):
        company = serializer.validated_data.get('company')
        require_capability(self.request.user, company.id, 'manage_suppliers')
        ids = _scoped_company_ids(self.request.user)
        if ids is not None and company.id not in set(ids):
            raise PermissionDenied('No perteneces a esta empresa.')
        serializer.save()

    def perform_update(self, serializer):
        require_capability(self.request.user, serializer.instance.company_id, 'manage_suppliers')
        serializer.save()

    def perform_destroy(self, instance):
        require_capability(self.request.user, instance.company_id, 'manage_suppliers')
        if instance.purchase_orders.exists() or instance.goods_receipts.exists():
            raise ValidationError('No se puede eliminar proveedor con historial. Desactívalo.')
        instance.delete()


class PurchaseOrderViewSet(viewsets.ModelViewSet):
    serializer_class = PurchaseOrderSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get','post','patch','head','options']

    def get_queryset(self):
        qs = PurchaseOrder.objects.select_related('company','branch','supplier','created_by').prefetch_related('lines__product','receipts').all()
        ids = _scoped_company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)
        company = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if company:
            qs = qs.filter(company_id=company)
        supplier = self.request.query_params.get('supplier')
        if supplier:
            qs = qs.filter(supplier_id=supplier)
        status_q = self.request.query_params.get('status')
        if status_q:
            qs = qs.filter(status=status_q)
        company = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if ids is not None and company:
            from apps.core.permissions import scoped_branch_ids
            b = scoped_branch_ids(self.request.user, company)
            if b is not None:
                qs = qs.filter(branch_id__in=b)
        return qs

    def create(self, request, *args, **kwargs):
        s = PurchaseOrderCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        company = get_object_or_404(Company, id=v['company'])
        require_capability(request.user, company.id, 'manage_purchases')
        ids = _scoped_company_ids(request.user)
        if ids is not None and company.id not in set(ids):
            raise PermissionDenied('No perteneces a esta empresa.')
        branch = get_object_or_404(Branch, id=v['branch'], company=company)
        from apps.core.permissions import enforce_branch_scope
        enforce_branch_scope(request.user, company.id, branch.id)
        supplier = get_object_or_404(Supplier, id=v['supplier'], company=company)
        line_payloads = []
        for line in v['lines']:
            product = get_object_or_404(Product, id=line['product'], company=company)
            line_payloads.append({'product': product, 'qty_ordered': line['qty_ordered'], 'unit_cost': line.get('unit_cost', product.cost)})
        order, created = create_purchase_order(
            user=request.user, company=company, branch=branch, supplier=supplier,
            expected_date=v.get('expected_date'), notes=v.get('notes',''), idempotency_key=v.get('idempotency_key',''),
            lines=line_payloads,
        )
        out = PurchaseOrderSerializer(order).data
        return Response(out, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    def partial_update(self, request, *args, **kwargs):
        order = self.get_object()
        require_capability(request.user, order.company_id, 'manage_purchases')
        if order.status != PurchaseOrder.STATUS_DRAFT:
            raise ValidationError('Solo se puede editar una orden en borrador.')
        # simple editable fields only
        for field in ['notes', 'expected_date']:
            if field in request.data:
                setattr(order, field, request.data.get(field))
        order.save()
        return Response(PurchaseOrderSerializer(order).data)

    @action(detail=True, methods=['post'])
    def confirm(self, request, pk=None):
        order = self.get_object()
        from apps.core.permissions import enforce_branch_scope
        enforce_branch_scope(request.user, order.company_id, order.branch_id)
        require_capability(request.user, order.company_id, 'manage_purchases')
        order = confirm_purchase_order(user=request.user, company=order.company, order=order)
        return Response(PurchaseOrderSerializer(order).data)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        order = self.get_object()
        from apps.core.permissions import enforce_branch_scope
        enforce_branch_scope(request.user, order.company_id, order.branch_id)
        require_capability(request.user, order.company_id, 'manage_purchases')
        order = cancel_purchase_order(user=request.user, company=order.company, order=order)
        return Response(PurchaseOrderSerializer(order).data)

    @action(detail=True, methods=['post'])
    def receive(self, request, pk=None):
        order = self.get_object()
        from apps.core.permissions import enforce_branch_scope
        enforce_branch_scope(request.user, order.company_id, order.branch_id)
        require_capability(request.user, order.company_id, 'manage_purchases')
        s = GoodsReceiptCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        receipt, created = receive_purchase_order(
            user=request.user, company=order.company, order=order,
            idempotency_key=v['idempotency_key'], lines=v['lines'], notes=v.get('notes',''),
        )
        return Response(GoodsReceiptSerializer(receipt).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class GoodsReceiptViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = GoodsReceiptSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = GoodsReceipt.objects.select_related('company','branch','supplier','purchase_order','received_by').prefetch_related('lines__product').all()
        ids = _scoped_company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)
        company = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if company:
            qs = qs.filter(company_id=company)
        order = self.request.query_params.get('purchase_order')
        if order:
            qs = qs.filter(purchase_order_id=order)
        company = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if ids is not None and company:
            from apps.core.permissions import scoped_branch_ids
            b = scoped_branch_ids(self.request.user, company)
            if b is not None:
                qs = qs.filter(branch_id__in=b)
        return qs


from apps.cash.models import CashSession
from .models import SupplierPayable, SupplierPayment


class SupplierPayableViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = SupplierPayable.objects.select_related('supplier','company').all().order_by('-created_at')
        ids = _scoped_company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)
        company = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if company:
            qs = qs.filter(company_id=company)
        supplier = self.request.query_params.get('supplier')
        if supplier:
            qs = qs.filter(supplier_id=supplier)
        status_q = self.request.query_params.get('status')
        if status_q:
            qs = qs.filter(status=status_q)
        return qs

    def list(self, request, *args, **kwargs):
        company = request.query_params.get('company') or request.headers.get('X-Company-Id')
        if company:
            from apps.tenancy.models import Company as _C
            require_capability(request.user, _C.objects.filter(id=company).values_list('id', flat=True).first() or company, 'view_purchases')
        qs = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(qs)
        items = page if page is not None else qs
        data = []
        for p in items:
            data.append({
                'id': str(p.id), 'company': str(p.company_id), 'supplier': str(p.supplier_id), 'supplier_name': p.supplier.name,
                'source_type': p.source_type, 'source_id': p.source_id, 'invoice_number': p.invoice_number,
                'issue_date': p.issue_date, 'due_date': p.due_date, 'total_amount': str(p.total_amount),
                'balance': str(_payable_balance(p)), 'status': p.status, 'notes': p.notes, 'created_at': p.created_at,
            })
        if page is not None:
            return self.get_paginated_response(data)
        return Response({'results': data})

    def retrieve(self, request, *args, **kwargs):
        p = self.get_object()
        require_capability(request.user, p.company_id, 'view_purchases')
        entries = list(p.entries.order_by('created_at').values('id','entry_type','amount','reference_type','reference_id','note','created_at'))
        return Response({
            'id': str(p.id), 'company': str(p.company_id), 'supplier': str(p.supplier_id), 'supplier_name': p.supplier.name,
            'source_type': p.source_type, 'source_id': p.source_id, 'invoice_number': p.invoice_number,
            'issue_date': p.issue_date, 'due_date': p.due_date, 'total_amount': str(p.total_amount),
            'balance': str(_payable_balance(p)), 'status': p.status, 'notes': p.notes, 'created_at': p.created_at,
            'entries': entries,
        })

    @action(detail=False, methods=['get'], url_path='summary')
    def summary(self, request):
        company = request.query_params.get('company') or request.headers.get('X-Company-Id')
        if not company:
            raise ValidationError({'company': 'Requerido.'})
        require_capability(request.user, company, 'view_purchases')
        supplier = request.query_params.get('supplier')
        return Response({'results': supplier_debt_summary(company_id=company, supplier_id=supplier)})


class SupplierPaymentViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = SupplierPaymentSerializer

    def get_queryset(self):
        qs = SupplierPayment.objects.select_related('supplier','company','branch').all().order_by('-created_at')
        ids = _scoped_company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)
        company = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if company:
            qs = qs.filter(company_id=company)
        supplier = self.request.query_params.get('supplier')
        if supplier:
            qs = qs.filter(supplier_id=supplier)
        company = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if ids is not None and company:
            from apps.core.permissions import scoped_branch_ids
            b = scoped_branch_ids(self.request.user, company)
            if b is not None:
                qs = qs.filter(branch_id__in=b)
        return qs

    def create(self, request, *args, **kwargs):
        s = SupplierPaymentCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        company = get_object_or_404(Company, id=v['company'])
        require_capability(request.user, company.id, 'manage_purchases')
        ids = _scoped_company_ids(request.user)
        if ids is not None and company.id not in set(ids):
            raise PermissionDenied('No perteneces a esta empresa.')
        branch = get_object_or_404(Branch, id=v['branch'], company=company)
        from apps.core.permissions import enforce_branch_scope
        enforce_branch_scope(request.user, company.id, branch.id)
        supplier = get_object_or_404(Supplier, id=v['supplier'], company=company)
        cash_session = None
        if v.get('cash_session'):
            cash_session = get_object_or_404(CashSession, id=v['cash_session'], company=company)
        payment, created = create_supplier_payment(
            user=request.user, company=company, branch=branch, supplier=supplier,
            amount=v['amount'], method=v['method'], idempotency_key=v['idempotency_key'],
            cash_session=cash_session, reference=v.get('reference',''), notes=v.get('notes',''),
            allocations=v.get('allocations') or [],
        )
        return Response({
            'id': str(payment.id), 'company': str(payment.company_id), 'branch': str(payment.branch_id),
            'supplier': str(payment.supplier_id), 'supplier_name': supplier.name, 'amount': str(payment.amount),
            'method': payment.method, 'reference': payment.reference, 'status': payment.status, 'created_at': payment.created_at,
        }, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def void(self, request, pk=None):
        payment = self.get_object()
        # dedicated capability, fallback to manage_purchases for admin/supervisor roles
        try:
            require_capability(request.user, payment.company_id, 'void_purchases')
        except Exception:
            require_capability(request.user, payment.company_id, 'manage_purchases')
        payment, _ = void_supplier_payment(user=request.user, payment=payment)
        p = SupplierPayment.objects.select_related('supplier').get(id=payment.id)
        return Response({
            'id': str(p.id), 'company': str(p.company_id), 'branch': str(p.branch_id),
            'supplier': str(p.supplier_id), 'supplier_name': p.supplier.name, 'amount': str(p.amount),
            'method': p.method, 'reference': p.reference, 'status': p.status, 'created_at': p.created_at,
        })
