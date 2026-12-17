from decimal import Decimal
from django.db import models
from django.core.validators import MinValueValidator
from apps.core.models import UUIDModel, TimeStampedModel


class Customer(UUIDModel, TimeStampedModel):
    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='customers')
    name = models.CharField(max_length=200)
    phone = models.CharField(max_length=40, blank=True)
    address = models.TextField(blank=True)
    credit_limit = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0.00'))])
    is_active = models.BooleanField(default=True)

    class Meta:
        indexes = [models.Index(fields=['company', 'name']), models.Index(fields=['company', 'is_active'])]
        unique_together = [('company', 'name', 'phone')]

    def __str__(self):
        return self.name


class CustomerLedgerEntry(UUIDModel, TimeStampedModel):
    TYPE_DEBIT = 'DEBIT'   # sale on credit increases debt
    TYPE_CREDIT = 'CREDIT' # payment reduces debt
    TYPE_CHOICES = [(TYPE_DEBIT, 'Debit'), (TYPE_CREDIT, 'Credit')]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='customer_ledger_entries')
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='ledger_entries')
    entry_type = models.CharField(max_length=16, choices=TYPE_CHOICES)
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    reference_type = models.CharField(max_length=64, blank=True)
    reference_id = models.CharField(max_length=64, blank=True)
    note = models.CharField(max_length=255, blank=True)
    created_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, null=True, blank=True)
    idempotency_key = models.CharField(max_length=96, blank=True)

    class Meta:
        indexes = [models.Index(fields=['company', 'customer', 'created_at'])]
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], condition=~models.Q(idempotency_key=''), name='uniq_customer_ledger_idempo_company')
        ]
