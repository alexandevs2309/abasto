from rest_framework import viewsets, mixins
from rest_framework.exceptions import PermissionDenied
from .models import User, Membership
from .serializers import UserSerializer, UserCreateSerializer
from apps.core.permissions import MANAGE_ROLES


class UserViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    def get_serializer_class(self):
        if self.action == 'create':
            return UserCreateSerializer
        return UserSerializer

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return User.objects.all().order_by('username')
        company_ids = Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)
        shared_user_ids = Membership.objects.filter(company_id__in=company_ids, is_active=True).values_list('user_id', flat=True)
        return User.objects.filter(id__in=shared_user_ids).distinct().order_by('username')

    def perform_create(self, serializer):
        user = self.request.user
        if not user.is_superuser:
            allowed = Membership.objects.filter(user=user, is_active=True, role__in=MANAGE_ROLES).exists()
            if not allowed:
                raise PermissionDenied('Solo owner/admin puede crear usuarios.')
        serializer.save()

    def perform_update(self, serializer):
        user = self.request.user
        if not user.is_superuser:
            allowed = Membership.objects.filter(user=user, is_active=True, role__in=MANAGE_ROLES).exists()
            if not allowed:
                raise PermissionDenied('Solo owner/admin puede editar usuarios.')
        serializer.save()
