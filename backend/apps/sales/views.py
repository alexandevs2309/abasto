from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.identity.models import Membership
from apps.core.permissions import user_has_company_role, BRANCH_WRITE_ROLES
from apps.tenancy.models import Company, Branch
from apps.cash.models import Terminal, CashSession
from .models import Sale
from .serializers import SaleSerializer, SaleConfirmSerializer, SaleReturnCreateSerializer, SaleReturnSerializer
from .services import confirm_sale, void_sale, create_sale_return


def _company_ids(user):
    if user.is_superuser:
        return None
    return Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)


class SaleViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = SaleSerializer

    def get_queryset(self):
        qs = Sale.objects.select_related('company', 'branch', 'terminal', 'cash_session', 'created_by').prefetch_related('lines', 'payments').all().order_by('-created_at')
        ids = _company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)
        p = self.request.query_params
        for key, field in [('company','company_id'), ('branch','branch_id'), ('terminal','terminal_id'), ('created_by','created_by_id'), ('status','status')]:
            if p.get(key):
                qs = qs.filter(**{field: p[key]})
        if p.get('sale_number'): qs = qs.filter(sale_number__icontains=p['sale_number'])
        if p.get('search'):
            from django.db.models import Q
            q=p['search']
            qs = qs.filter(Q(sale_number__icontains=q) | Q(notes__icontains=q))
        if p.get('date_from'): qs = qs.filter(created_at__date__gte=p['date_from'])
        if p.get('date_to'): qs = qs.filter(created_at__date__lte=p['date_to'])
        if p.get('payment_method'): qs = qs.filter(payments__method=p['payment_method']).distinct()
        return qs

    @action(detail=False, methods=['post'], url_path='confirm')
    def confirm(self, request):
        s = SaleConfirmSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data

        company = Company.objects.filter(id=v['company']).first()
        branch = Branch.objects.filter(id=v['branch']).first()
        terminal = Terminal.objects.filter(id=v['terminal']).first()
        cash_session = CashSession.objects.select_related('cash_register').filter(id=v['cash_session']).first()
        if not company or not branch or not terminal or not cash_session:
            raise ValidationError({'detail': 'Empresa/sucursal/terminal/sesión inválida.'})
        if branch.company_id != company.id:
            raise ValidationError({'branch': 'Sucursal no pertenece a empresa.'})

        user = request.user
        if not user.is_superuser:
            from django.db.models import Q
            allowed = Membership.objects.filter(user=user, company=company, is_active=True).filter(Q(branch_id__isnull=True) | Q(branch_id=branch.id)).exists()
            if not allowed:
                raise PermissionDenied('No perteneces a esta empresa/sucursal.')
            if not user_has_company_role(user, company.id, BRANCH_WRITE_ROLES + ['cashier']):
                raise PermissionDenied('No tienes rol para vender.')

        # normalize line product refs
        lines = []
        from apps.catalog.models import Product
        for line in v['lines']:
            product = Product.objects.filter(id=line['product'], company=company).first()
            if not product:
                raise ValidationError({'lines': f'Producto inválido: {line["product"]}.'})
            lines.append({'product': product, 'quantity': line['quantity'], 'discount_amount': line.get('discount_amount', 0)})

        customer = None
        if v.get('customer'):
            from apps.customers.models import Customer
            customer = Customer.objects.filter(id=v['customer'], company=company).first()
            if not customer:
                raise ValidationError({'customer': 'Cliente inválido.'})
        sale = confirm_sale(user=user, data={
            'company': company,
            'branch': branch,
            'terminal': terminal,
            'cash_session': cash_session,
            'customer': customer.id if customer else None,
            'idempotency_key': v['idempotency_key'],
            'notes': v.get('notes', ''),
            'lines': lines,
            'payments': v['payments'],
        })
        return Response(SaleSerializer(sale).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='void')
    def void(self, request, pk=None):
        sale = self.get_object()
        user = request.user
        if not user.is_superuser:
            from django.db.models import Q
            if not Membership.objects.filter(user=user, company=sale.company, is_active=True).filter(Q(branch_id__isnull=True) | Q(branch_id=sale.branch_id)).exists():
                raise PermissionDenied('No perteneces a esta empresa/sucursal.')
            from apps.core.permissions import user_has_company_role, MANAGE_ROLES
            if not user_has_company_role(user, sale.company_id, MANAGE_ROLES):
                raise PermissionDenied('Solo owner/admin puede anular ventas.')
        reason = (request.data.get('reason') or '').strip()
        sale = void_sale(user=user, sale=sale, reason=reason, idempotency_key=request.data.get('idempotency_key',''))
        return Response(SaleSerializer(sale).data)

    @action(detail=True, methods=['post'], url_path='returns')
    def returns_create(self, request, pk=None):
        sale = self.get_object()
        user = request.user
        if not user.is_superuser:
            from django.db.models import Q
            if not Membership.objects.filter(user=user, company=sale.company, is_active=True).filter(Q(branch_id__isnull=True) | Q(branch_id=sale.branch_id)).exists():
                raise PermissionDenied('No perteneces a esta empresa/sucursal.')
            from apps.core.permissions import user_has_company_role, MANAGE_ROLES, BRANCH_WRITE_ROLES
            if not user_has_company_role(user, sale.company_id, MANAGE_ROLES + BRANCH_WRITE_ROLES):
                raise PermissionDenied('No tienes rol para devolver ventas.')
        s = SaleReturnCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        sr = create_sale_return(user=user, sale=sale, data=s.validated_data)
        return Response(SaleReturnSerializer(sr).data, status=201)
