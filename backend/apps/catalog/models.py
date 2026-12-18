from decimal import Decimal
from django.db import models
from django.core.validators import MinValueValidator
from apps.core.models import UUIDModel, TimeStampedModel


class Category(UUIDModel, TimeStampedModel):
    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='categories')
    name = models.CharField(max_length=120)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = [('company', 'name')]
        ordering = ['name']

    def __str__(self):
        return self.name


class Product(UUIDModel, TimeStampedModel):
    UNIT_UND = 'UND'
    UNIT_LB = 'LB'
    UNIT_KG = 'KG'
    UNIT_LITRO = 'LITRO'
    UNIT_CAJA = 'CAJA'
    UNIT_PAQUETE = 'PAQUETE'
    UNIT_CHOICES = [
        (UNIT_UND,'Unidad'),(UNIT_LB,'Libra'),(UNIT_KG,'Kilogramo'),(UNIT_LITRO,'Litro'),(UNIT_CAJA,'Caja'),(UNIT_PAQUETE,'Paquete')
    ]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='products')
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, blank=True, related_name='products')
    sku = models.CharField(max_length=64)
    barcode = models.CharField(max_length=64, blank=True)
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    image = models.ImageField(upload_to='products/', null=True, blank=True)
    sale_unit = models.CharField(max_length=16, choices=UNIT_CHOICES, default=UNIT_UND)
    purchase_unit = models.CharField(max_length=16, choices=UNIT_CHOICES, default=UNIT_UND)
    purchase_to_sale_factor = models.DecimalField(max_digits=12, decimal_places=4, default=Decimal('1.0000'), validators=[MinValueValidator(Decimal('0.0001'))])
    is_weighable = models.BooleanField(default=False)
    min_stock = models.DecimalField(max_digits=12, decimal_places=3, default=Decimal('0.000'), validators=[MinValueValidator(Decimal('0.000'))])
    cost = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0.00'))])
    price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0.00'))])
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0.00'))])  # %
    stock_qty = models.DecimalField(max_digits=12, decimal_places=3, default=Decimal('0.000'))
    track_inventory = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = [('company', 'sku')]
        indexes = [
            models.Index(fields=['company', 'name']),
            models.Index(fields=['company', 'barcode']),
            models.Index(fields=['company', 'is_active']),
        ]
        ordering = ['name']

    def __str__(self):
        return f'{self.sku} - {self.name}'
