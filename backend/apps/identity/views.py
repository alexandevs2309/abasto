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

    def _guard_role_escalation(self, company_id, actor, target_membership, new_role):
        from rest_framework.exceptions import PermissionDenied
        from .models import Membership
        actor_is_owner = Membership.objects.filter(user=actor, company_id=company_id, role=Membership.ROLE_OWNER, is_active=True).exists() or actor.is_superuser
        # Only owners can create/assign owner role or modify owner memberships
        target_is_owner = bool(target_membership and target_membership.role == Membership.ROLE_OWNER)
        wants_owner = new_role == Membership.ROLE_OWNER
        if (target_is_owner or wants_owner) and not actor_is_owner:
            raise PermissionDenied('Solo un owner puede asignar o modificar el rol owner.')
        # Prevent self role escalation/demotion via API
        if target_membership and str(target_membership.user_id) == str(actor.id):
            if new_role and new_role != target_membership.role:
                raise PermissionDenied('No puedes cambiar tu propio rol.')
            if target_membership.is_active is False:
                pass

    def perform_create(self, serializer):
        company = serializer.validated_data["company"]
        require_capability(self.request.user, company.id, 'manage_memberships')
        self._guard_role_escalation(company.id, self.request.user, None, serializer.validated_data.get('role'))
        super().perform_create(serializer)

    def perform_update(self, serializer):
        instance = self.get_object()
        company = instance.company
        incoming = set(serializer.validated_data.keys())
        # Allow user to set their own default cash register (UX) without manage_memberships.
        self_only_default = (
            str(instance.user_id) == str(self.request.user.id)
            and incoming.issubset({'default_cash_register'})
        )
        if not self_only_default:
            require_capability(self.request.user, company.id, 'manage_memberships')
            new_role = serializer.validated_data.get('role', instance.role)
            self._guard_role_escalation(company.id, self.request.user, instance, new_role)
            # prevent self-deactivation
            if str(instance.user_id) == str(self.request.user.id) and serializer.validated_data.get('is_active') is False:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied('No puedes desactivar tu propia membresía.')
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        require_capability(self.request.user, instance.company_id, 'manage_memberships')
        super().perform_destroy(instance)
