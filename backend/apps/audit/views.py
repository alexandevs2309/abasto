from rest_framework import viewsets, mixins
from rest_framework.exceptions import PermissionDenied
from .models import AuditLog
from .serializers import AuditLogSerializer
from apps.identity.models import Membership
from apps.core.capability import user_has_capability


class AuditLogViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = AuditLogSerializer

    def get_queryset(self):
        user = self.request.user
        qs = AuditLog.objects.select_related("actor", "company").all()
        if not user.is_superuser:
            company_ids = list(Membership.objects.filter(user=user, is_active=True).values_list("company_id", flat=True))
            allowed = [cid for cid in company_ids if user_has_capability(user, cid, 'view_audit')]
            if not allowed:
                raise PermissionDenied('No tienes permiso para ver auditoría.')
            qs = qs.filter(company_id__in=allowed)
        p = self.request.query_params
        if (p.get('company') or self.request.headers.get('X-Company-Id')): qs = qs.filter(company_id=p['company'])
        if p.get('actor'): qs = qs.filter(actor_id=p['actor'])
        if p.get('action'): qs = qs.filter(action__icontains=p['action'])
        if p.get('entity_type'): qs = qs.filter(entity_type__icontains=p['entity_type'])
        if p.get('entity_id'): qs = qs.filter(entity_id=p['entity_id'])
        if p.get('date_from'): qs = qs.filter(occurred_at__date__gte=p['date_from'])
        if p.get('date_to'): qs = qs.filter(occurred_at__date__lte=p['date_to'])
        return qs
