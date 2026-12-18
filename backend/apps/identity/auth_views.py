from rest_framework.authtoken.views import ObtainAuthToken
from rest_framework.authtoken.models import Token
from rest_framework.response import Response
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from .serializers import UserSerializer
from .models import Membership


ROLE_CAPABILITIES = {
    'owner': {'manage_branches','manage_terminals','manage_cash_registers','manage_users','manage_memberships','manage_categories','manage_products','view_sales','create_sales','void_sales','manage_returns','view_inventory','manage_inventory','view_cash','open_cash','close_cash','view_reports','view_audit','manage_profile','change_password'},
    'admin': {'manage_branches','manage_terminals','manage_cash_registers','manage_users','manage_memberships','manage_categories','manage_products','view_sales','create_sales','void_sales','manage_returns','view_inventory','manage_inventory','view_cash','open_cash','close_cash','view_reports','view_audit','manage_profile','change_password'},
    'supervisor': {'manage_categories','manage_products','view_sales','create_sales','manage_returns','view_inventory','manage_inventory','view_cash','open_cash','close_cash','view_reports','manage_profile','change_password'},
    'cashier': {'view_sales','create_sales','view_inventory','view_cash','open_cash','close_cash','manage_profile','change_password'},
}

def _capabilities_for_user(user):
    roles = Membership.objects.filter(user=user, is_active=True).values_list('role', flat=True)
    caps = set()
    for r in roles:
        caps |= ROLE_CAPABILITIES.get(r, set())
    return sorted(caps)

def _memberships_payload(user):
    qs = Membership.objects.filter(user=user, is_active=True).select_related('company','branch')
    return [{
        'company_id': str(m.company_id),
        'company_name': m.company.name,
        'company_business_type': m.company.business_type or '',
        'branch_id': str(m.branch_id) if m.branch_id else None,
        'branch_name': m.branch.name if m.branch_id else None,
        'role': m.role,
    } for m in qs]


class LoginView(ObtainAuthToken):
    def post(self, request, *args, **kwargs):
        serializer = self.serializer_class(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                "token": token.key,
                "user": UserSerializer(user).data,
                "memberships": _memberships_payload(user),
                "capabilities": _capabilities_for_user(user),
            }
        )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me(request):
    return Response({
        "user": UserSerializer(request.user).data,
        "memberships": _memberships_payload(request.user),
        "capabilities": _capabilities_for_user(request.user),
    })
