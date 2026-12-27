from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from django.db.models import Sum
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.identity.models import Membership
from apps.core.permissions import user_has_company_role, MANAGE_ROLES, BRANCH_WRITE_ROLES
from apps.core.capability import require_capability
from apps.audit.services import log_action
from apps.sync.services import enqueue_outbox
from .models import Terminal, CashRegister, CashSession, CashMovement
from .serializers import (
    TerminalSerializer, CashRegisterSerializer, CashSessionSerializer, CashMovementSerializer,
    OpenCashSessionSerializer, CloseCashSessionSerializer
)
from .movement_serializers import CashMovementReadSerializer, ManualCashMovementCreateSerializer
from .manual_movement_service import create_manual_cash_movement


def _scoped_company_ids(user):
    if user.is_superuser:
        return None
    return Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)


def _requested_company_id(request):
    return request.query_params.get('company') or request.headers.get('X-Company-Id')


class TerminalViewSet(viewsets.ModelViewSet):
    serializer_class = TerminalSerializer

    def get_queryset(self):
        qs = Terminal.objects.select_related('company', 'branch').all()
        company_id = _requested_company_id(self.request)
        ids = _scoped_company_ids(self.request.user)
        if ids is None:
            return qs.filter(company_id=company_id) if company_id else qs
        if company_id and str(company_id) in [str(x) for x in ids]:
            ids = [company_id]
        return qs.filter(company_id__in=ids)

    def create(self, request, *args, **kwargs):
        company_id = request.data.get('company') or _requested_company_id(request)
        if company_id and not request.user.is_superuser:
            require_capability(request.user, company_id, 'manage_terminals')
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        company = serializer.validated_data['company']
        branch = serializer.validated_data['branch']
        if branch.company_id != company.id:
            raise ValidationError({'branch': 'Sucursal no pertenece a la empresa.'})
        require_capability(self.request.user, company.id, 'manage_terminals')
        super().perform_create(serializer)

    def perform_update(self, serializer):
        company = self.get_object().company
        require_capability(self.request.user, company.id, 'manage_terminals')
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        require_capability(self.request.user, instance.company_id, 'manage_terminals')
        super().perform_destroy(instance)


class CashRegisterViewSet(viewsets.ModelViewSet):
    serializer_class = CashRegisterSerializer

    def get_queryset(self):
        qs = CashRegister.objects.select_related('company', 'branch', 'terminal').all()
        company_id = _requested_company_id(self.request)
        ids = _scoped_company_ids(self.request.user)
        if ids is None:
            return qs.filter(company_id=company_id) if company_id else qs
        if company_id and str(company_id) in [str(x) for x in ids]:
            ids = [company_id]
        return qs.filter(company_id__in=ids)

    def create(self, request, *args, **kwargs):
        company_id = request.data.get('company') or _requested_company_id(request)
        if company_id and not request.user.is_superuser:
            require_capability(request.user, company_id, 'manage_cash_registers')
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        company = serializer.validated_data['company']
        branch = serializer.validated_data['branch']
        terminal = serializer.validated_data['terminal']
        if branch.company_id != company.id or terminal.company_id != company.id or terminal.branch_id != branch.id:
            raise ValidationError({'terminal': 'Terminal/sucursal no pertenece a la empresa.'})
        require_capability(self.request.user, company.id, 'manage_cash_registers')
        super().perform_create(serializer)

    def perform_update(self, serializer):
        company = self.get_object().company
        require_capability(self.request.user, company.id, 'manage_cash_registers')
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        require_capability(self.request.user, instance.company_id, 'manage_cash_registers')
        super().perform_destroy(instance)


class CashSessionViewSet(viewsets.ModelViewSet):
    serializer_class = CashSessionSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def create(self, request, *args, **kwargs):
        raise PermissionDenied('Use /api/v1/cash-sessions/open/.')

    def get_queryset(self):
        qs = CashSession.objects.select_related('company', 'branch', 'cash_register', 'opened_by').all().order_by('-opened_at')
        ids = _scoped_company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)
        p = self.request.query_params
        for key, field in [('status','status'), ('branch','branch_id'), ('cash_register','cash_register_id'), ('opened_by','opened_by_id'), ('company','company_id')]:
            if p.get(key): qs = qs.filter(**{field: p[key]})
        if p.get('date_from'): qs = qs.filter(opened_at__date__gte=p['date_from'])
        if p.get('date_to'): qs = qs.filter(opened_at__date__lte=p['date_to'])
        company = (p.get('company') or self.request.headers.get('X-Company-Id'))
        if ids is not None and company:
            from apps.core.permissions import scoped_branch_ids
            b = scoped_branch_ids(self.request.user, company)
            if b is not None:
                qs = qs.filter(branch_id__in=b)
        return qs

    @action(detail=False, methods=['post'], url_path='open')
    def open_session(self, request):
        s = OpenCashSessionSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        reg_qs = CashRegister.objects.select_related('company', 'branch', 'terminal')
        ids = _scoped_company_ids(request.user)
        if ids is not None:
            reg_qs = reg_qs.filter(company_id__in=ids)
        reg = reg_qs.filter(id=s.validated_data['cash_register']).first()
        if not reg:
            raise ValidationError({'cash_register': 'Caja no encontrada.'})
        if not request.user.is_superuser and not Membership.objects.filter(user=request.user, company=reg.company, is_active=True).exists():
            raise PermissionDenied('No perteneces a esta empresa.')
        from apps.core.permissions import enforce_branch_scope
        enforce_branch_scope(request.user, reg.company_id, reg.branch_id)
        require_capability(request.user, reg.company_id, 'open_cash')
        from django.db import IntegrityError
        try:
            with transaction.atomic():
                locked = CashRegister.objects.select_for_update().get(id=reg.id)
                if CashSession.objects.filter(cash_register=locked, status=CashSession.STATUS_OPEN).exists():
                    raise ValidationError({'cash_register': 'Ya existe una sesión abierta para esta caja.'})
                session = CashSession.objects.create(
                    company=locked.company,
                    branch=locked.branch,
                    cash_register=locked,
                    opened_by=request.user,
                    status=CashSession.STATUS_OPEN,
                    opening_amount=s.validated_data['opening_amount'],
                    expected_amount=s.validated_data['opening_amount'],
                    note=s.validated_data.get('note', ''),
                )
        except IntegrityError:
            raise ValidationError({'cash_register': 'Ya existe una sesión abierta para esta caja.'})
        log_action(actor=request.user, company=reg.company, action='cash_session.opened', entity_type='CashSession', entity_id=session.id, after={'opening_amount': str(session.opening_amount)})
        enqueue_outbox(company=reg.company, branch=reg.branch, entity_type='CashSession', entity_id=str(session.id),
                       event_type='cash.session.opened', idempotency_key=f'cash.session.opened:{session.id}',
                       payload={'session_id': str(session.id), 'opening_amount': str(session.opening_amount)})
        return Response(CashSessionSerializer(session).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='close')
    def close_session(self, request, pk=None):
        session = self.get_object()
        require_capability(request.user, session.company_id, 'close_cash')
        from apps.core.permissions import enforce_branch_scope
        enforce_branch_scope(request.user, session.company_id, session.branch_id)
        s = CloseCashSessionSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        with transaction.atomic():
            session = CashSession.objects.select_for_update().get(pk=session.id)
            if session.status != CashSession.STATUS_OPEN:
                raise ValidationError({'session': 'La sesión no está abierta.'})
            ins = session.movements.filter(movement_type__in=[CashMovement.TYPE_IN, CashMovement.TYPE_SALE]).aggregate(t=Sum('amount'))['t'] or Decimal('0.00')
            outs = session.movements.filter(movement_type__in=[CashMovement.TYPE_OUT, CashMovement.TYPE_REFUND]).aggregate(t=Sum('amount'))['t'] or Decimal('0.00')
            expected = Decimal(session.opening_amount) + ins - outs
            denominations = s.validated_data.get('denominations')
            counted = s.validated_data.get('counted_amount')
            breakdown = None
            if denominations is not None:
                total = Decimal('0.00')
                breakdown = []
                items = denominations.items() if isinstance(denominations, dict) else denominations
                if isinstance(denominations, dict):
                    for value, qty in items:
                        v = Decimal(str(value)); q = Decimal(str(qty))
                        if q < 0: raise ValidationError({'denominations': 'Cantidad inválida.'})
                        line_total = (v * q).quantize(Decimal('0.01'))
                        total += line_total
                        breakdown.append({'value': str(v), 'qty': str(q), 'total': str(line_total)})
                elif isinstance(denominations, list):
                    for row in items:
                        v = Decimal(str(row.get('value')))
                        q = Decimal(str(row.get('qty', 0)))
                        if q < 0: raise ValidationError({'denominations': 'Cantidad inválida.'})
                        line_total = (v * q).quantize(Decimal('0.01'))
                        total += line_total
                        breakdown.append({'value': str(v), 'qty': str(q), 'total': str(line_total)})
                else:
                    raise ValidationError({'denominations': 'Formato inválido.'})
                counted = total.quantize(Decimal('0.01'))
            if counted is None:
                raise ValidationError({'counted_amount': 'Debes enviar counted_amount o denominations.'})
            counted = Decimal(str(counted)).quantize(Decimal('0.01'))
            session.expected_amount = expected
            session.counted_amount = counted
            session.difference_amount = counted - expected
            session.status = CashSession.STATUS_CLOSED
            session.closed_by = request.user
            session.closed_at = timezone.now()
            session.note = (session.note + '\n' + s.validated_data.get('note', '')).strip()
            if breakdown is not None:
                session.count_breakdown = {'items': breakdown, 'total': str(counted)}
            session.save(update_fields=['expected_amount','counted_amount','difference_amount','status','closed_by','closed_at','note','count_breakdown','updated_at'])
        log_action(actor=request.user, company=session.company, action='cash_session.closed', entity_type='CashSession', entity_id=session.id, after={'expected': str(session.expected_amount), 'counted': str(session.counted_amount), 'difference': str(session.difference_amount)})
        enqueue_outbox(company=session.company, branch=session.branch, entity_type='CashSession', entity_id=str(session.id),
                       event_type='cash.session.closed', idempotency_key=f'cash.session.closed:{session.id}',
                       payload={'session_id': str(session.id), 'expected': str(session.expected_amount), 'counted': str(session.counted_amount), 'difference': str(session.difference_amount)})
        return Response(CashSessionSerializer(session).data)

    @action(detail=True, methods=['get'], url_path='summary')
    def summary(self, request, pk=None):
        session = self.get_object()
        require_capability(request.user, session.company_id, 'view_cash')
        from apps.core.permissions import enforce_branch_scope
        enforce_branch_scope(request.user, session.company_id, session.branch_id)
        qs = CashMovement.objects.filter(session=session)
        def sum_amount(*types, reference_type=None):
            q = qs
            if types:
                q = q.filter(movement_type__in=types)
            if reference_type:
                q = q.filter(reference_type=reference_type)
            return q.aggregate(t=Sum('amount'))['t'] or Decimal('0.00')

        sales_in = sum_amount('IN', 'SALE', reference_type='SALE')
        refunds_out = sum_amount('OUT', 'REFUND', reference_type='REFUND')
        manual_in = sum_amount('IN', reference_type='MANUAL')
        manual_out = sum_amount('OUT', reference_type='MANUAL')
        supplier_pay_out = sum_amount('OUT', reference_type='SUPPLIER_PAYMENT')
        supplier_pay_void_in = sum_amount('IN', reference_type='SUPPLIER_PAYMENT_VOID')
        expense_out = sum_amount('OUT', reference_type='EXPENSE')
        expense_void_in = sum_amount('IN', reference_type='EXPENSE_VOID')
        customer_in = sum_amount('IN', reference_type='CUSTOMER_PAYMENT')
        total_in = qs.filter(movement_type__in=['IN','SALE']).aggregate(t=Sum('amount'))['t'] or Decimal('0.00')
        total_out = qs.filter(movement_type__in=['OUT','REFUND']).aggregate(t=Sum('amount'))['t'] or Decimal('0.00')
        expected = (Decimal(session.opening_amount) + total_in - total_out).quantize(Decimal('0.01'))
        return Response({
            'session_id': str(session.id),
            'status': session.status,
            'opened_at': session.opened_at,
            'closed_at': session.closed_at,
            'opening_amount': str(Decimal(session.opening_amount).quantize(Decimal('0.01'))),
            'expected_amount': str(expected),
            'counted_amount': str(session.counted_amount) if session.counted_amount is not None else None,
            'difference_amount': str(session.difference_amount) if session.difference_amount is not None else None,
            'breakdown': {
                'sales_cash_in': str(sales_in),
                'customer_payments_in': str(customer_in),
                'manual_in': str(manual_in),
                'manual_out': str(manual_out),
                'supplier_payments_out': str(supplier_pay_out),
                'supplier_payment_reversals_in': str(supplier_pay_void_in),
                'expenses_out': str(expense_out),
                'expense_reversals_in': str(expense_void_in),
                'refunds_out': str(refunds_out),
                'total_in': str(total_in),
                'total_out': str(total_out),
            }
        })


class CashMovementViewSet(viewsets.ModelViewSet):
    serializer_class = CashMovementReadSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        qs = CashMovement.objects.select_related('company', 'branch', 'session', 'created_by').all().order_by('-created_at')
        ids = _scoped_company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)
        params = self.request.query_params
        company = (params.get('company') or self.request.headers.get('X-Company-Id'))
        branch = params.get('branch')
        session = params.get('session')
        movement_type = params.get('movement_type')
        reference_type = params.get('reference_type')
        reference_id = params.get('reference_id')
        if company:
            qs = qs.filter(company_id=company)
        if branch:
            qs = qs.filter(branch_id=branch)
        if session:
            qs = qs.filter(session_id=session)
        if movement_type:
            qs = qs.filter(movement_type=movement_type)
        if reference_type:
            qs = qs.filter(reference_type=reference_type)
        if reference_id:
            qs = qs.filter(reference_id=reference_id)
        company = (params.get('company') or self.request.headers.get('X-Company-Id'))
        if ids is not None and company:
            from apps.core.permissions import scoped_branch_ids
            b = scoped_branch_ids(self.request.user, company)
            if b is not None:
                qs = qs.filter(branch_id__in=b)
        return qs

    def create(self, request, *args, **kwargs):
        s = ManualCashMovementCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        session = CashSession.objects.select_related('company', 'branch').filter(id=v['session']).first()
        if not session:
            raise ValidationError({'session': 'Sesión inválida.'})
        if not request.user.is_superuser:
            ids = _scoped_company_ids(request.user)
            if ids is None or session.company_id not in set(ids):
                raise PermissionDenied('No perteneces a esta empresa.')
            from apps.core.permissions import enforce_branch_scope
            enforce_branch_scope(request.user, session.company_id, session.branch_id)
        require_capability(request.user, session.company_id, 'open_cash')
        movement = create_manual_cash_movement(
            user=request.user, session=session, movement_type=v['movement_type'], amount=v['amount'],
            reason=v['reason'], reference_type=v.get('reference_type','MANUAL'), reference_id=v.get('reference_id',''),
            idempotency_key=v['idempotency_key']
        )
        return Response(CashMovementReadSerializer(movement).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        raise PermissionDenied('Los movimientos de caja son inmutables.')
    def partial_update(self, request, *args, **kwargs):
        raise PermissionDenied('Los movimientos de caja son inmutables.')
    def destroy(self, request, *args, **kwargs):
        raise PermissionDenied('Los movimientos de caja no se eliminan.')
