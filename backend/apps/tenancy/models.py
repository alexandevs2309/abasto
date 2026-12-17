from django.db import models
from apps.core.models import UUIDModel, TimeStampedModel


class Company(UUIDModel, TimeStampedModel):
    name = models.CharField(max_length=200)
    legal_name = models.CharField(max_length=200, blank=True)
    tax_id = models.CharField(max_length=32, blank=True, db_index=True)  # RNC/cedula
    country_code = models.CharField(max_length=2, default="DO")
    currency_code = models.CharField(max_length=3, default="DOP")
    timezone = models.CharField(max_length=64, default="America/Santo_Domingo")
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name = "Company"
        verbose_name_plural = "Companies"

    def __str__(self) -> str:
        return self.name


class Branch(UUIDModel, TimeStampedModel):
    company = models.ForeignKey(Company, on_delete=models.PROTECT, related_name="branches")
    code = models.CharField(max_length=32)
    name = models.CharField(max_length=200)
    address = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = [("company", "code")]
        indexes = [models.Index(fields=["company", "is_active"]) ]

    def __str__(self) -> str:
        return f"{self.company_id}:{self.code}"
