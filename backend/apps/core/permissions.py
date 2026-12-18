from apps.identity.models import Membership

ROLE_OWNER = Membership.ROLE_OWNER
ROLE_ADMIN = Membership.ROLE_ADMIN
ROLE_SUPERVISOR = Membership.ROLE_SUPERVISOR
ROLE_CASHIER = Membership.ROLE_CASHIER

MANAGE_ROLES = [ROLE_OWNER, ROLE_ADMIN]
BRANCH_WRITE_ROLES = [ROLE_OWNER, ROLE_ADMIN, ROLE_SUPERVISOR]

ROLE_CAPABILITIES = {
    ROLE_OWNER: {'manage_branches','manage_terminals','manage_cash_registers','manage_users','manage_memberships','manage_categories','manage_products','view_sales','create_sales','void_sales','manage_returns','view_inventory','manage_inventory','view_cash','open_cash','close_cash','view_reports','view_audit','manage_profile','change_password','manage_settings'},
    ROLE_ADMIN: {'manage_branches','manage_terminals','manage_cash_registers','manage_users','manage_memberships','manage_categories','manage_products','view_sales','create_sales','void_sales','manage_returns','view_inventory','manage_inventory','view_cash','open_cash','close_cash','view_reports','view_audit','manage_profile','change_password','manage_settings'},
    ROLE_SUPERVISOR: {'manage_categories','manage_products','view_sales','create_sales','manage_returns','view_inventory','manage_inventory','view_cash','open_cash','close_cash','view_reports','manage_profile','change_password'},
    ROLE_CASHIER: {'view_sales','create_sales','view_inventory','view_cash','open_cash','close_cash','manage_profile','change_password'},
}

CAPABILITY_ALIASES = {
    'view_catalog': 'manage_products',
    'view_customers': 'view_sales',
    'manage_customers': 'create_sales',
}


def user_has_company_role(user, company_id, roles) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    return Membership.objects.filter(user=user, company_id=company_id, is_active=True, role__in=roles).exists()


def user_capabilities(user, company_id=None) -> set[str]:
    if not user or not user.is_authenticated:
        return set()
    if user.is_superuser:
        return set().union(*ROLE_CAPABILITIES.values())
    qs = Membership.objects.filter(user=user, is_active=True)
    if company_id:
        qs = qs.filter(company_id=company_id)
    caps = set()
    for role in qs.values_list('role', flat=True):
        caps |= ROLE_CAPABILITIES.get(role, set())
    return caps


def user_has_capability(user, company_id, capability: str) -> bool:
    cap = CAPABILITY_ALIASES.get(capability, capability)
    return cap in user_capabilities(user, company_id)
