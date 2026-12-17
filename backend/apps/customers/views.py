from decimal import Decimal
from django.db import transaction
from django.db.models import Sum, Case, When, DecimalField, F
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.identity.models import Membership
from apps.core.permissions import user_has_company_role, BRANCH_WRITE_ROLES
from apps.audit.services import log_action
from .models import Customer, CustomerLedgerEntry
from .serializers import CustomerSerializer, CustomerLedgerEntrySerializer, CustomerPaymentSerializer


def _company_ids(user):
    if user.is_superuser:
        return None
    return Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)


class CustomerViewSet(viewsets.ModelViewSet):
    serializer_class = CustomerSerializer

    def get_queryset(self):
        qs = Customer.objects.all().order_by('name')
        ids = _company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)
        company = self.request.query_params.get('company')
        if company:
            qs = qs.filter(company_id=company)
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(name__icontains=search)
        return qs

    def perform_create(self, serializer):
        company = serializer.validated_data['company']
        if not self.request.user.is_superuser and not user_has_company_role(self.request.user, company.id, BRANCH_WRITE_ROLES):
            raise PermissionDenied('No tienes rol para crear clientes.')
        serializer.save()

    def perform_update(self, serializer):
        company = self.get_object().company
        if not self.request.user.is_superuser and not user_has_company_role(self.request.user, company.id, BRANCH_WRITE_ROLES):
            raise PermissionDenied('No tienes rol para editar clientes.')
        serializer.save()

    @action(detail=True, methods=['get'], url_path='ledger')
    def ledger(self, request, pk=None):
        customer = self.get_object()
        qs = customer.ledger_entries.all().order_by('-created_at')
        page = self.paginate_queryset(qs)
        ser = CustomerLedgerEntrySerializer(page or qs, many=True)
        if page is not None:
            return self.get_paginated_response(ser.data)
        return Response(ser.data)

    @action(detail=False, methods=['post'], url_path='payments')
    def payments(self, request):
        s = CustomerPaymentSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        customer = Customer.objects.select_related('company').filter(id=v['customer']).first()
        if not customer:
            raise ValidationError({'customer': 'Cliente inválido.'})
        if not request.user.is_superuser:
            ids = _company_ids(request.user)
            if ids is None or customer.company_id not in set(ids):
                raise PermissionDenied('No perteneces a esta empresa.')
            if not user_has_company_role(request.user, customer.company_id, BRANCH_WRITE_ROLES):
                raise PermissionDenied('No tienes rol para registrar abonos.')
        amount = Decimal(v['amount'])
        if amount <= 0:
            raise ValidationError({'amount': 'Monto inválido.'})
        idempotency_key = (v['idempotency_key'] or '').strip()
        if not idempotency_key:
            raise ValidationError({'idempotency_key': 'Requerido.'})
        with transaction.atomic():
            customer = Customer.objects.select_for_update().get(id=customer.id)
            existing = CustomerLedgerEntry.objects.filter(company=customer.company, idempotency_key=idempotency_key).select_for_update().first()
            if existing:
                if existing.customer_id != customer.id or Decimal(existing.amount) != amount or existing.entry_type != CustomerLedgerEntry.TYPE_CREDIT:
                    raise ValidationError({'idempotency_key': 'La clave de idempotencia ya fue usada con un payload diferente.'})
                return Response(CustomerLedgerEntrySerializer(existing).data, status=status.HTTP_200_OK)
            # balance check
            agg = CustomerLedgerEntry.objects.filter(company=customer.company, customer=customer).aggregate(
                deb=Sum(Case(When(entry_type=CustomerLedgerEntry.TYPE_DEBIT, then='amount'), default=Decimal('0.00'), output_field=DecimalField(max_digits=12, decimal_places=2))),
                cre=Sum(Case(When(entry_type=CustomerLedgerEntry.TYPE_CREDIT, then='amount'), default=Decimal('0.00'), output_field=DecimalField(max_digits=12, decimal_places=2))),
            )
            balance = (agg['deb'] or Decimal('0.00')) - (agg['cre'] or Decimal('0.00'))
            if amount > balance:
                raise ValidationError({'amount': f'El abono excede el saldo pendiente ({balance}).'})
            entry = CustomerLedgerEntry.objects.create(
                company=customer.company, customer=customer, entry_type=CustomerLedgerEntry.TYPE_CREDIT,
                amount=amount, reference_type=v.get('reference_type','PAYMENT')[:64], reference_id=(v.get('reference_id') or '')[:64],
                note=(v.get('note') or '')[:255], created_by=request.user, idempotency_key=idempotency_key,
            )
            # optional cash movement if session provided
            cash_session_id = v.get('cash_session')
            if cash_session_id:
                from apps.cash.models import CashSession, CashMovement
                session = CashSession.objects.select_for_update().filter(id=cash_session_id, company=customer.company).first()
                if not session:
                    raise ValidationError({'cash_session': 'Sesión inválida.'})
                if session.status != CashSession.STATUS_OPEN:
                    raise ValidationError({'cash_session': 'La sesión de caja no está abierta.'})
                CashMovement.objects.create(
                    company=customer.company, branch=session.branch, session=session,
                    movement_type=CashMovement.TYPE_IN, amount=amount,
                    reason=f'Abono cliente {customer.name}', reference_type='CUSTOMER_PAYMENT', reference_id=str(entry.id),
                    created_by=request.user, idempotency_key=f'custpay:{entry.id}:cash',
                )
            log_action(actor=request.user, company=customer.company, action='customer.payment', entity_type='CustomerLedgerEntry', entity_id=entry.id,
                       after={'customer': str(customer.id), 'amount': str(amount), 'idempotency_key': idempotency_key, 'cash_session': str(cash_session_id) if cash_session_id else None})
        return Response(CustomerLedgerEntrySerializer(entry).data, status=status.HTTP_201_CREATED)
