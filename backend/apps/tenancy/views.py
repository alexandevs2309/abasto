from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied
from .models import Company, Branch
from .serializers import CompanySerializer, BranchSerializer
from apps.identity.models import Membership
from apps.core.audit import AuditModelViewSetMixin
from apps.core.permissions import user_has_company_role, MANAGE_ROLES, BRANCH_WRITE_ROLES, ROLE_OWNER
from apps.core.capability import require_capability
from apps.audit.services import log_action


class CompanyViewSet(AuditModelViewSetMixin, viewsets.ModelViewSet):
    serializer_class = CompanySerializer
    audit_entity_type = "Company"

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return Company.objects.all().order_by("name")
        company_ids = Membership.objects.filter(user=user, is_active=True).values_list("company_id", flat=True)
        return Company.objects.filter(id__in=company_ids).order_by("name")

    def perform_create(self, serializer):
        # Cualquier usuario autenticado puede crear empresa (bootstrap); se le asigna owner.
        super().perform_create(serializer)
        company = serializer.instance
        # Bootstrap owner membership para el creador (incluye superuser para flujo demo).
        Membership.objects.get_or_create(
            user=self.request.user,
            company=company,
            branch=None,
            role=Membership.ROLE_OWNER,
            defaults={"is_active": True},
        )
        log_action(
            actor=self.request.user,
            company=company,
            action="membership.bootstrap_owner",
            entity_type="Membership",
            entity_id=self.request.user.id,
            after={"company": str(company.id), "role": Membership.ROLE_OWNER},
        )

    def perform_update(self, serializer):
        company = self.get_object()
        require_capability(self.request.user, company.id, 'manage_settings')
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        require_capability(self.request.user, instance.id, 'manage_settings')
        super().perform_destroy(instance)


class BranchViewSet(AuditModelViewSetMixin, viewsets.ModelViewSet):
    serializer_class = BranchSerializer
    audit_entity_type = "Branch"

    def get_queryset(self):
        user = self.request.user
        qs = Branch.objects.select_related("company").all().order_by("code")
        company_id = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if user.is_superuser:
            return qs.filter(company_id=company_id) if company_id else qs
        company_ids = Membership.objects.filter(user=user, is_active=True).values_list("company_id", flat=True)
        if company_id and str(company_id) in [str(x) for x in company_ids]:
            company_ids = [company_id]
        return qs.filter(company_id__in=company_ids)

    def perform_create(self, serializer):
        company = serializer.validated_data["company"]
        require_capability(self.request.user, company.id, 'manage_branches')
        super().perform_create(serializer)

    def perform_update(self, serializer):
        company = self.get_object().company
        require_capability(self.request.user, company.id, 'manage_branches')
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        require_capability(self.request.user, instance.company_id, 'manage_branches')
        super().perform_destroy(instance)
