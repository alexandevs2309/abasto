from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied
from .models import Membership
from .serializers import MembershipSerializer
from apps.core.audit import AuditModelViewSetMixin
from apps.core.permissions import user_has_company_role, MANAGE_ROLES
from apps.core.capability import require_capability


class MembershipViewSet(AuditModelViewSetMixin, viewsets.ModelViewSet):
    serializer_class = MembershipSerializer
    audit_entity_type = "Membership"

    def get_queryset(self):
        user = self.request.user
        qs = Membership.objects.select_related("company", "branch", "user").all()
        company_id = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if user.is_superuser:
            return qs.filter(company_id=company_id) if company_id else qs
        company_ids = Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)
        if company_id and str(company_id) in [str(x) for x in company_ids]:
            company_ids = [company_id]
        return qs.filter(company_id__in=company_ids)

    def perform_create(self, serializer):
        company = serializer.validated_data["company"]
        require_capability(self.request.user, company.id, 'manage_memberships')
        super().perform_create(serializer)

    def perform_update(self, serializer):
        company = self.get_object().company
        require_capability(self.request.user, company.id, 'manage_memberships')
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        require_capability(self.request.user, instance.company_id, 'manage_memberships')
        super().perform_destroy(instance)
