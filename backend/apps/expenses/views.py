from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied
from django.shortcuts import get_object_or_404

from apps.identity.models import Membership
from apps.tenancy.models import Company, Branch
from apps.cash.models import CashSession
from apps.purchases.models import Supplier
from apps.core.capability import require_capability
from .models import Expense, ExpenseCategory
from .serializers import ExpenseSerializer, ExpenseCreateSerializer, ExpenseCategorySerializer
from .services import create_expense, void_expense


def _scoped_company_ids(user):
    if user.is_superuser:
        return None
    return Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)


class ExpenseCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = ExpenseCategorySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = ExpenseCategory.objects.all().order_by('name')
        ids = _scoped_company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)
        company = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if company:
            qs = qs.filter(company_id=company)
        return qs

    def perform_create(self, serializer):
        company = serializer.validated_data.get('company')
        require_capability(self.request.user, company.id, 'manage_expenses')
        serializer.save()

    def perform_update(self, serializer):
        require_capability(self.request.user, serializer.instance.company_id, 'manage_expenses')
        serializer.save()


class ExpenseViewSet(viewsets.ModelViewSet):
    serializer_class = ExpenseSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        qs = Expense.objects.select_related('company', 'branch', 'category', 'supplier', 'created_by').all().order_by('-created_at')
        ids = _scoped_company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)
        company = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if company:
            qs = qs.filter(company_id=company)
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
        s = ExpenseCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        company = get_object_or_404(Company, id=v['company'])
        require_capability(request.user, company.id, 'manage_expenses')
        ids = _scoped_company_ids(request.user)
        if ids is not None and company.id not in set(ids):
            raise PermissionDenied('No perteneces a esta empresa.')
        branch = get_object_or_404(Branch, id=v['branch'], company=company)
        from apps.core.permissions import enforce_branch_scope
        enforce_branch_scope(request.user, company.id, branch.id)
        category = get_object_or_404(ExpenseCategory, id=v['category'], company=company) if v.get('category') else None
        supplier = get_object_or_404(Supplier, id=v['supplier'], company=company) if v.get('supplier') else None
        cash_session = get_object_or_404(CashSession, id=v['cash_session'], company=company) if v.get('cash_session') else None
        expense, created = create_expense(
            user=request.user, company=company, branch=branch, category=category, supplier=supplier,
            description=v['description'], amount=v['amount'], idempotency_key=v['idempotency_key'],
            expense_date=v.get('expense_date'), payment_method=v.get('payment_method', 'CASH'),
            cash_session=cash_session, reference=v.get('reference',''), notes=v.get('notes',''), post_now=True,
        )
        return Response(ExpenseSerializer(expense).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def void(self, request, pk=None):
        expense = self.get_object()
        from apps.core.permissions import enforce_branch_scope
        enforce_branch_scope(request.user, expense.company_id, expense.branch_id)
        require_capability(request.user, expense.company_id, 'manage_expenses')
        expense, _ = void_expense(expense=expense, user=request.user)
        return Response(ExpenseSerializer(expense).data)
