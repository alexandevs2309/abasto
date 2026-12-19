from rest_framework import viewsets, mixins
from rest_framework.exceptions import PermissionDenied
from .models import User, Membership
from .serializers import UserSerializer, UserCreateSerializer
from apps.core.permissions import MANAGE_ROLES, user_capabilities


class UserViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    def get_serializer_class(self):
        if self.action == 'create':
            return UserCreateSerializer
        return UserSerializer

    def get_queryset(self):
        user = self.request.user
        company_id = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if user.is_superuser:
            qs = User.objects.all()
            if company_id:
                qs = qs.filter(memberships__company_id=company_id, memberships__is_active=True)
            return qs.distinct().order_by('username')
        company_ids = Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)
        if company_id and str(company_id) in [str(x) for x in company_ids]:
            company_ids = [company_id]
        shared_user_ids = Membership.objects.filter(company_id__in=company_ids, is_active=True).values_list('user_id', flat=True)
        return User.objects.filter(id__in=shared_user_ids).distinct().order_by('username')

    def perform_create(self, serializer):
        user = self.request.user
        if not user.is_superuser and 'manage_users' not in user_capabilities(user):
            raise PermissionDenied('No tienes permiso para crear usuarios.')
        serializer.save()

    def perform_update(self, serializer):
        user = self.request.user
        if not user.is_superuser and 'manage_users' not in user_capabilities(user):
            raise PermissionDenied('No tienes permiso para editar usuarios.')
        serializer.save()

    def perform_destroy(self, instance):
        user = self.request.user
        if not user.is_superuser and 'manage_users' not in user_capabilities(user):
            raise PermissionDenied('No tienes permiso para eliminar usuarios.')
        if instance.id == user.id:
            raise PermissionDenied('No puedes eliminar tu propio usuario.')
        try:
            instance.delete()
        except Exception:
            # fallback: deactivate when protected by relations
            instance.is_active = False
            instance.save(update_fields=['is_active'])
