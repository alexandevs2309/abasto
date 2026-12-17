from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied
from .models import Membership
from .serializers import MembershipSerializer
from apps.core.audit import AuditModelViewSetMixin
from apps.core.permissions import user_has_company_role, MANAGE_ROLES


class MembershipViewSet(AuditModelViewSetMixin, viewsets.ModelViewSet):
    serializer_class = MembershipSerializer
    audit_entity_type = "Membership"

    def get_queryset(self):
        user = self.request.user
        qs = Membership.objects.select_related("company", "branch", "user").all()
        if user.is_superuser:
            return qs
        company_ids = Membership.objects.filter(user=user, is_active=True).values_list("company_id", flat=True)
        return qs.filter(company_id__in=company_ids)

    def _can_manage(self, user, company):
        return user_has_company_role(user, company.id, MANAGE_ROLES)

    def perform_create(self, serializer):
        user = self.request.user
        company = serializer.validated_data["company"]
        if not self._can_manage(user, company):
            raise PermissionDenied("Solo owner/admin de la empresa puede crear membresías.")
        super().perform_create(serializer)

    def perform_update(self, serializer):
        user = self.request.user
        company = self.get_object().company
        if not self._can_manage(user, company):
            raise PermissionDenied("Solo owner/admin de la empresa puede actualizar membresías.")
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        user = self.request.user
        if not self._can_manage(user, instance.company):
            raise PermissionDenied("Solo owner/admin de la empresa puede eliminar membresías.")
        super().perform_destroy(instance)
