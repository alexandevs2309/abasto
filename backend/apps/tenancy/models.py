from django.db import models
from apps.core.models import UUIDModel, TimeStampedModel


class Company(UUIDModel, TimeStampedModel):
    TYPE_COLMADO = 'colmado'
    TYPE_MINIMARKET = 'minimarket'
    TYPE_SUPERMARKET = 'supermarket'
    BUSINESS_TYPE_CHOICES = [
        (TYPE_COLMADO, 'Colmado'),
        (TYPE_MINIMARKET, 'Minimarket'),
        (TYPE_SUPERMARKET, 'Supermercado'),
    ]

    name = models.CharField(max_length=200)
    legal_name = models.CharField(max_length=200, blank=True)
    tax_id = models.CharField(max_length=32, blank=True, db_index=True)  # RNC/cedula
    phone = models.CharField(max_length=32, blank=True)
    address = models.TextField(blank=True)
    logo = models.ImageField(upload_to='companies/', null=True, blank=True)
    country_code = models.CharField(max_length=2, default="DO")
    currency_code = models.CharField(max_length=3, default="DOP")
    timezone = models.CharField(max_length=64, default="America/Santo_Domingo")
    business_type = models.CharField(max_length=20, choices=BUSINESS_TYPE_CHOICES, blank=True, default='')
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
