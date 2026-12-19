from apps.identity.models import Membership

ROLE_OWNER = Membership.ROLE_OWNER
ROLE_ADMIN = Membership.ROLE_ADMIN
ROLE_SUPERVISOR = Membership.ROLE_SUPERVISOR
ROLE_CASHIER = Membership.ROLE_CASHIER
ROLE_AUDITOR = Membership.ROLE_AUDITOR
ROLE_WAREHOUSE = Membership.ROLE_WAREHOUSE

MANAGE_ROLES = [ROLE_OWNER, ROLE_ADMIN]
BRANCH_WRITE_ROLES = [ROLE_OWNER, ROLE_ADMIN, ROLE_SUPERVISOR]

ROLE_CAPABILITIES = {
    ROLE_OWNER: {'manage_branches','manage_terminals','manage_cash_registers','manage_users','manage_memberships','manage_categories','manage_products','view_customers','manage_customers','view_sales','create_sales','void_sales','manage_returns','view_inventory','manage_inventory','view_cash','open_cash','close_cash','view_reports','view_audit','manage_profile','change_password','manage_settings','view_suppliers','manage_suppliers','view_purchases','manage_purchases','void_purchases','view_expenses','manage_expenses','view_costs'},
    ROLE_ADMIN: {'manage_branches','manage_terminals','manage_cash_registers','manage_users','manage_memberships','manage_categories','manage_products','view_customers','manage_customers','view_sales','create_sales','void_sales','manage_returns','view_inventory','manage_inventory','view_cash','open_cash','close_cash','view_reports','view_audit','manage_profile','change_password','manage_settings','view_suppliers','manage_suppliers','view_purchases','manage_purchases','void_purchases','view_expenses','manage_expenses','view_costs'},
    ROLE_SUPERVISOR: {'manage_categories','manage_products','view_customers','manage_customers','view_sales','create_sales','manage_returns','view_inventory','manage_inventory','view_cash','open_cash','close_cash','view_reports','manage_profile','change_password','view_suppliers','manage_suppliers','view_purchases','manage_purchases','view_expenses','manage_expenses','view_costs'},
    ROLE_CASHIER: {'view_customers','manage_customers','view_sales','create_sales','view_inventory','view_cash','open_cash','close_cash','manage_profile','change_password'},
    # Read-only / audit
    ROLE_AUDITOR: {'view_customers','view_sales','view_inventory','view_cash','view_reports','view_audit','manage_profile','change_password','view_suppliers','view_purchases','view_expenses','view_costs'},
    # Inventory / receiving operations (no sales/cash management)
    ROLE_WAREHOUSE: {'manage_categories','manage_products','view_inventory','manage_inventory','view_suppliers','manage_suppliers','view_purchases','manage_purchases','view_reports','manage_profile','change_password','view_costs'},
}

CAPABILITY_ALIASES = {
    'view_catalog': 'manage_products',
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
    for m in qs.only('role', 'capability_overrides'):
        role_caps = set(ROLE_CAPABILITIES.get(m.role, set()))
        ov = m.capability_overrides or {}
        allow = set(ov.get('allow') or [])
        deny = set(ov.get('deny') or [])
        role_caps |= allow
        role_caps -= deny
        caps |= role_caps
    return caps


def user_has_capability(user, company_id, capability: str) -> bool:
    cap = CAPABILITY_ALIASES.get(capability, capability)
    return cap in user_capabilities(user, company_id)


def scoped_branch_ids(user, company_id):
    """Return None for all-branches access, else a set/list of allowed branch IDs."""
    if not user or not user.is_authenticated:
        return []
    if user.is_superuser:
        return None
    qs = Membership.objects.filter(user=user, company_id=company_id, is_active=True)
    if not qs.exists():
        return []
    if qs.filter(branch_id__isnull=True).exists():
        return None
    return list(qs.exclude(branch_id__isnull=True).values_list('branch_id', flat=True).distinct())


def enforce_branch_scope(user, company_id, branch_id):
    allowed = scoped_branch_ids(user, company_id)
    if allowed is None:
        return
    if not branch_id or str(branch_id) not in {str(x) for x in allowed}:
        from rest_framework.exceptions import PermissionDenied
        raise PermissionDenied('No tienes acceso a esta sucursal.')
