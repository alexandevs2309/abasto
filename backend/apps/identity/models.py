from django.contrib.auth.models import AbstractUser
from django.db import models
from apps.core.models import UUIDModel, TimeStampedModel


class User(AbstractUser, UUIDModel):
    """Usuario de plataforma. La pertenencia a empresa se modela por Membership."""

    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=40, blank=True)

    class Meta:
        indexes = [models.Index(fields=["username"]), models.Index(fields=["email"])]


class Membership(UUIDModel, TimeStampedModel):
    """Vínculo usuario-empresa-sucursal con rol."""

    ROLE_OWNER = "owner"
    ROLE_ADMIN = "admin"
    ROLE_SUPERVISOR = "supervisor"
    ROLE_CASHIER = "cashier"
    ROLE_AUDITOR = "auditor"
    ROLE_WAREHOUSE = "warehouse"
    ROLE_CHOICES = [
        (ROLE_OWNER, "Owner"),
        (ROLE_ADMIN, "Admin"),
        (ROLE_SUPERVISOR, "Supervisor"),
        (ROLE_CASHIER, "Cashier"),
        (ROLE_AUDITOR, "Auditor"),
        (ROLE_WAREHOUSE, "Warehouse"),
    ]

    user = models.ForeignKey("identity.User", on_delete=models.CASCADE, related_name="memberships")
    company = models.ForeignKey("tenancy.Company", on_delete=models.CASCADE, related_name="memberships")
    branch = models.ForeignKey(
        "tenancy.Branch", on_delete=models.CASCADE, null=True, blank=True, related_name="memberships"
    )
    role = models.CharField(max_length=32, choices=ROLE_CHOICES)
    is_active = models.BooleanField(default=True)
    default_cash_register = models.ForeignKey(
        "cash.CashRegister", on_delete=models.SET_NULL, null=True, blank=True, related_name="default_memberships"
    )
    # Optional granular overrides: {"allow":[...], "deny":[...]} (MVP)
    capability_overrides = models.JSONField(default=dict, blank=True)

    class Meta:
        unique_together = [("user", "company", "branch", "role")]
        indexes = [
            models.Index(fields=["company", "user", "is_active"]),
            models.Index(fields=["company", "branch"]),
        ]

    def __str__(self) -> str:
        return f"{self.user_id}@{self.company_id}:{self.role}"
