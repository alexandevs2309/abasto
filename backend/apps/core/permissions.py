from apps.identity.models import Membership

ROLE_OWNER = Membership.ROLE_OWNER
ROLE_ADMIN = Membership.ROLE_ADMIN
ROLE_SUPERVISOR = Membership.ROLE_SUPERVISOR
ROLE_CASHIER = Membership.ROLE_CASHIER

MANAGE_ROLES = [ROLE_OWNER, ROLE_ADMIN]
BRANCH_WRITE_ROLES = [ROLE_OWNER, ROLE_ADMIN, ROLE_SUPERVISOR]


def user_has_company_role(user, company_id, roles) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    return Membership.objects.filter(user=user, company_id=company_id, is_active=True, role__in=roles).exists()
