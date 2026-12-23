from rest_framework.authtoken.views import ObtainAuthToken
from rest_framework.authtoken.models import Token
from rest_framework.response import Response
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework import status
from rest_framework.throttling import ScopedRateThrottle
from .serializers import UserSerializer
from .models import Membership
from apps.core.permissions import user_capabilities
from apps.audit.services import log_action


class LoginThrottle(ScopedRateThrottle):
    scope = 'login'
    def get_rate(self):
        from django.conf import settings
        if getattr(settings, 'DISABLE_LOGIN_THROTTLE', False):
            return None
        return super().get_rate()


def _memberships_payload(user):
    qs = Membership.objects.filter(user=user, is_active=True).select_related('company','branch','default_cash_register','default_cash_register__terminal','default_cash_register__branch')
    items = []
    for m in qs:
        reg = m.default_cash_register
        items.append({
            'membership_id': str(m.id),
            'company_id': str(m.company_id),
            'company_name': m.company.name,
            'company_business_type': m.company.business_type or '',
            'branch_id': str(m.branch_id) if m.branch_id else None,
            'branch_name': m.branch.name if m.branch_id else None,
            'role': m.role,
            'default_cash_register_id': str(reg.id) if reg else None,
            'default_cash_register_name': reg.name if reg else None,
            'default_terminal_id': str(reg.terminal_id) if reg else None,
            'default_terminal_name': reg.terminal.name if (reg and getattr(reg,'terminal',None)) else None,
            'default_register_branch_id': str(reg.branch_id) if reg else None,
        })
    return items


class LoginView(ObtainAuthToken):
    throttle_classes = [LoginThrottle]
    def post(self, request, *args, **kwargs):
        serializer = self.serializer_class(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        # rotate token on login
        Token.objects.filter(user=user).delete()
        token = Token.objects.create(user=user)
        try:
            log_action(actor=user, company=None, action='auth.login', entity_type='User', entity_id=str(user.id), after={'username': user.username})
        except Exception:
            pass
        return Response(
            {
                "token": token.key,
                "user": UserSerializer(user).data,
                "memberships": _memberships_payload(user),
                "capabilities": sorted(user_capabilities(user)),
            }
        )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout(request):
    Token.objects.filter(user=request.user).delete()
    try:
        log_action(actor=request.user, company=None, action='auth.logout', entity_type='User', entity_id=str(request.user.id), after={'username': request.user.username})
    except Exception:
        pass
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me(request):
    return Response({
        "user": UserSerializer(request.user).data,
        "memberships": _memberships_payload(request.user),
        "capabilities": sorted(user_capabilities(request.user)),
    })


from rest_framework.views import APIView
from rest_framework.permissions import AllowAny
from django.db import transaction
from apps.tenancy.models import Company
from .models import User


class RegisterView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @transaction.atomic
    def post(self, request):
        data = request.data or {}
        username = (data.get('username') or '').strip()
        password = data.get('password') or ''
        email = (data.get('email') or '').strip()
        company_name = (data.get('company_name') or '').strip()
        business_type = (data.get('business_type') or '').strip()
        if not username or not password or not company_name:
            return Response({'detail': 'Usuario, contraseña y nombre del negocio son requeridos.'}, status=status.HTTP_400_BAD_REQUEST)
        allowed = {c[0] for c in Company.BUSINESS_TYPE_CHOICES}
        if business_type not in allowed:
            return Response({'detail': 'Debes seleccionar el tipo de negocio (colmado, minimarket o supermarket).'}, status=status.HTTP_400_BAD_REQUEST)
        if len(password) < 8:
            return Response({'detail': 'La contraseña debe tener al menos 8 caracteres.'}, status=status.HTTP_400_BAD_REQUEST)
        if User.objects.filter(username=username).exists():
            return Response({'detail': 'Ese usuario ya existe.'}, status=status.HTTP_400_BAD_REQUEST)
        user = User.objects.create_user(username=username, password=password, email=email)
        company = Company.objects.create(name=company_name, business_type=business_type or '')
        from apps.tenancy.models import Branch
        from apps.cash.models import Terminal, CashRegister
        branch = Branch.objects.create(company=company, code='S1', name='Principal')
        terminal = Terminal.objects.create(company=company, branch=branch, code='T1', name='Caja Principal')
        register = CashRegister.objects.create(company=company, branch=branch, terminal=terminal, name='Caja 1')
        Membership.objects.create(user=user, company=company, role=Membership.ROLE_OWNER, is_active=True, branch=branch, default_cash_register=register)
        Token.objects.filter(user=user).delete()
        token = Token.objects.create(user=user)
        return Response({
            'token': token.key,
            'user': UserSerializer(user).data,
            'memberships': _memberships_payload(user),
            'capabilities': sorted(user_capabilities(user)),
        }, status=status.HTTP_201_CREATED)
