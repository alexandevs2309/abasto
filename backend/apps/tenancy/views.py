from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied
from .models import Company, Branch
from .serializers import CompanySerializer, BranchSerializer
from apps.identity.models import Membership
from apps.core.audit import AuditModelViewSetMixin
from apps.core.permissions import user_has_company_role, MANAGE_ROLES, BRANCH_WRITE_ROLES, ROLE_OWNER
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
        user = self.request.user
        if not user_has_company_role(user, company.id, MANAGE_ROLES):
            raise PermissionDenied("Solo owner/admin puede actualizar la empresa.")
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        user = self.request.user
        if not user_has_company_role(user, instance.id, [ROLE_OWNER]):
            raise PermissionDenied("Solo owner puede eliminar la empresa.")
        super().perform_destroy(instance)


class BranchViewSet(AuditModelViewSetMixin, viewsets.ModelViewSet):
    serializer_class = BranchSerializer
    audit_entity_type = "Branch"

    def get_queryset(self):
        user = self.request.user
        qs = Branch.objects.select_related("company").all().order_by("code")
        if user.is_superuser:
            return qs
        company_ids = Membership.objects.filter(user=user, is_active=True).values_list("company_id", flat=True)
        return qs.filter(company_id__in=company_ids)

    def perform_create(self, serializer):
        user = self.request.user
        company = serializer.validated_data["company"]
        if not user_has_company_role(user, company.id, BRANCH_WRITE_ROLES):
            raise PermissionDenied("No tienes rol permitido para crear sucursales en esta empresa.")
        super().perform_create(serializer)

    def perform_update(self, serializer):
        user = self.request.user
        company = self.get_object().company
        if not user_has_company_role(user, company.id, BRANCH_WRITE_ROLES):
            raise PermissionDenied("No tienes rol permitido para actualizar sucursales.")
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        user = self.request.user
        company = instance.company
        if not user_has_company_role(user, company.id, MANAGE_ROLES):
            raise PermissionDenied("Solo owner/admin puede eliminar sucursales.")
        super().perform_destroy(instance)
