from rest_framework.exceptions import PermissionDenied
from .permissions import user_has_capability


def require_capability(user, company_id, capability: str):
    if not user or not user.is_authenticated:
        raise PermissionDenied('Autenticación requerida.')
    if getattr(user, 'is_superuser', False):
        return
    if not company_id:
        raise PermissionDenied('No se pudo determinar la empresa para validar permisos.')
    if not user_has_capability(user, company_id, capability):
        raise PermissionDenied(f'No tienes permiso para esta acción ({capability}).')
