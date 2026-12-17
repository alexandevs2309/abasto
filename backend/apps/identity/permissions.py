from rest_framework.permissions import BasePermission, SAFE_METHODS
from .models import Membership


class IsCompanyMemberOrSuperuser(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)


def has_company_role(user, company_id, roles):
    if user.is_superuser:
        return True
    return Membership.objects.filter(
        user=user, company_id=company_id, is_active=True, role__in=roles
    ).exists()
