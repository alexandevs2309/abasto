from decimal import Decimal
from django.db import models
from apps.core.models import UUIDModel, TimeStampedModel


class InventoryMovement(UUIDModel, TimeStampedModel):
    TYPE_IN = 'IN'
    TYPE_OUT = 'OUT'
    TYPE_SALE = 'SALE'
    TYPE_RETURN = 'RETURN'
    TYPE_ADJUSTMENT = 'ADJUSTMENT'
    TYPE_CHOICES = [
        (TYPE_IN, 'In'), (TYPE_OUT, 'Out'), (TYPE_SALE, 'Sale'), (TYPE_RETURN, 'Return'), (TYPE_ADJUSTMENT, 'Adjustment')
    ]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='inventory_movements')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, related_name='inventory_movements')
    product = models.ForeignKey('catalog.Product', on_delete=models.PROTECT, related_name='inventory_movements')
    movement_type = models.CharField(max_length=16, choices=TYPE_CHOICES)
    quantity = models.DecimalField(max_digits=12, decimal_places=3)  # positive for IN/RETURN, negative for OUT/SALE (or use sign by type)
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    reference_type = models.CharField(max_length=64, blank=True)
    reference_id = models.CharField(max_length=64, blank=True)
    note = models.CharField(max_length=255, blank=True)
    created_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, null=True, blank=True)
    idempotency_key = models.CharField(max_length=96, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=['company', 'branch', 'product', 'created_at']),
            models.Index(fields=['company', 'reference_type', 'reference_id']),
        ]
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], condition=~models.Q(idempotency_key=''), name='uniq_inventory_movement_idempo_company')
        ]

    def __str__(self):
        return f'{self.movement_type} {self.product_id} {self.quantity}'
