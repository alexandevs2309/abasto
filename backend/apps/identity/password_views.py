from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status, serializers
from django.contrib.auth.password_validation import validate_password


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)

    def validate_new_password(self, value):
        validate_password(value, self.context.get('user'))
        return value


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def change_password(request):
    s = ChangePasswordSerializer(data=request.data, context={'user': request.user})
    s.is_valid(raise_exception=True)
    if not request.user.check_password(s.validated_data['current_password']):
        return Response({'detail': 'Contraseña actual inválida.'}, status=status.HTTP_400_BAD_REQUEST)
    request.user.set_password(s.validated_data['new_password'])
    request.user.save(update_fields=['password'])
    return Response({'detail': 'Contraseña actualizada.'})


class ProfileSerializer(serializers.Serializer):
    first_name = serializers.CharField(required=False, allow_blank=True)
    last_name = serializers.CharField(required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)


@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def update_profile(request):
    s = ProfileSerializer(data=request.data, partial=True)
    s.is_valid(raise_exception=True)
    for k, v in s.validated_data.items():
        setattr(request.user, k, v)
    request.user.save(update_fields=list(s.validated_data.keys()) or ['first_name'])
    return Response({'id': str(request.user.id), 'username': request.user.username, 'email': request.user.email, 'first_name': request.user.first_name, 'last_name': request.user.last_name})
