from rest_framework.permissions import BasePermission, SAFE_METHODS
from .permissions import user_has_capability

class HasCompanyCapability(BasePermission):
    """Checks capability based on view.required_capabilities dict."""
    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        caps = getattr(view, 'required_capabilities', None)
        if not caps:
            return True
        action = getattr(view, 'action', None)
        cap = caps.get(action) or caps.get('*')
        if not cap:
            # fallback by method
            cap = caps.get('read') if request.method in SAFE_METHODS else caps.get('write')
        if not cap:
            return True
        company_id = request.query_params.get('company') or request.data.get('company') or request.headers.get('X-Company-Id')
        # if object-level/company-specific can't be determined, allow and let queryset/object checks enforce
        if not company_id:
            return True
        return user_has_capability(user, company_id, cap)
