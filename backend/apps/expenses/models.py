from decimal import Decimal
from django.db import models
from django.core.validators import MinValueValidator
from apps.core.models import UUIDModel, TimeStampedModel


class ExpenseCategory(UUIDModel, TimeStampedModel):
    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='expense_categories')
    name = models.CharField(max_length=120)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'expenses_category'
        unique_together = [('company', 'name')]
        indexes = [models.Index(fields=['company', 'is_active'])]

    def __str__(self):
        return self.name


class Expense(UUIDModel, TimeStampedModel):
    STATUS_DRAFT = 'DRAFT'
    STATUS_POSTED = 'POSTED'
    STATUS_VOIDED = 'VOIDED'
    STATUS_CHOICES = [(STATUS_DRAFT, 'Draft'), (STATUS_POSTED, 'Posted'), (STATUS_VOIDED, 'Voided')]

    METHOD_CASH = 'CASH'
    METHOD_TRANSFER = 'TRANSFER'
    METHOD_CARD = 'CARD'
    METHOD_OTHER = 'OTHER'
    METHOD_CHOICES = [(METHOD_CASH, 'Cash'), (METHOD_TRANSFER, 'Transfer'), (METHOD_CARD, 'Card'), (METHOD_OTHER, 'Other')]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='expenses')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, related_name='expenses')
    category = models.ForeignKey(ExpenseCategory, on_delete=models.PROTECT, related_name='expenses', null=True, blank=True)
    supplier = models.ForeignKey('purchases.Supplier', on_delete=models.PROTECT, related_name='expenses', null=True, blank=True)
    description = models.CharField(max_length=255)
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    expense_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_DRAFT)
    payment_method = models.CharField(max_length=16, choices=METHOD_CHOICES, default=METHOD_CASH)
    cash_session = models.ForeignKey('cash.CashSession', on_delete=models.PROTECT, null=True, blank=True, related_name='expenses')
    reference = models.CharField(max_length=64, blank=True)
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, related_name='expenses_created')
    idempotency_key = models.CharField(max_length=96)
    posted_at = models.DateTimeField(null=True, blank=True)
    voided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'expenses_expense'
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], name='uq_expense_company_idem')
        ]
        indexes = [models.Index(fields=['company', 'status', 'created_at']), models.Index(fields=['company', 'branch', 'created_at'])]
