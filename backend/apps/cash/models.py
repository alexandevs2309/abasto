from decimal import Decimal
from django.db import models
from django.core.validators import MinValueValidator
from apps.core.models import UUIDModel, TimeStampedModel


class Terminal(UUIDModel, TimeStampedModel):
    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='terminals')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, related_name='terminals')
    code = models.CharField(max_length=32)
    name = models.CharField(max_length=120)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = [('company', 'code')]
        indexes = [models.Index(fields=['company', 'branch', 'is_active'])]

    def __str__(self):
        return f'{self.code} ({self.branch_id})'


class CashRegister(UUIDModel, TimeStampedModel):
    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='cash_registers')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, related_name='cash_registers')
    terminal = models.OneToOneField(Terminal, on_delete=models.PROTECT, related_name='cash_register')
    name = models.CharField(max_length=120)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = [('company', 'name')]

    def __str__(self):
        return self.name


class CashSession(UUIDModel, TimeStampedModel):
    STATUS_OPEN = 'OPEN'
    STATUS_CLOSED = 'CLOSED'
    STATUS_CHOICES = [(STATUS_OPEN, 'Open'), (STATUS_CLOSED, 'Closed')]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='cash_sessions')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, related_name='cash_sessions')
    cash_register = models.ForeignKey(CashRegister, on_delete=models.PROTECT, related_name='sessions')
    opened_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, related_name='opened_cash_sessions')
    closed_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, null=True, blank=True, related_name='closed_cash_sessions')
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_OPEN)
    opening_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0.00'))])
    expected_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    counted_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    difference_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    opened_at = models.DateTimeField(auto_now_add=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    note = models.TextField(blank=True)
    count_breakdown = models.JSONField(null=True, blank=True, default=dict)

    class Meta:
        indexes = [models.Index(fields=['company', 'branch', 'status']), models.Index(fields=['cash_register', 'status'])]
        constraints = [
            models.UniqueConstraint(fields=['cash_register'], condition=models.Q(status='OPEN'), name='uniq_open_cash_session_per_register')
        ]

    def __str__(self):
        return f'{self.cash_register_id} {self.status}'


class CashMovement(UUIDModel, TimeStampedModel):
    TYPE_IN = 'IN'
    TYPE_OUT = 'OUT'
    TYPE_SALE = 'SALE'
    TYPE_REFUND = 'REFUND'
    TYPE_CHOICES = [(TYPE_IN, 'In'), (TYPE_OUT, 'Out'), (TYPE_SALE, 'Sale'), (TYPE_REFUND, 'Refund')]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='cash_movements')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, related_name='cash_movements')
    session = models.ForeignKey(CashSession, on_delete=models.PROTECT, related_name='movements')
    movement_type = models.CharField(max_length=16, choices=TYPE_CHOICES)
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    reason = models.CharField(max_length=255, blank=True)
    reference_type = models.CharField(max_length=64, blank=True)
    reference_id = models.CharField(max_length=64, blank=True)
    created_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, null=True, blank=True)
    idempotency_key = models.CharField(max_length=96, blank=True)

    class Meta:
        indexes = [models.Index(fields=['session', 'created_at']), models.Index(fields=['company', 'reference_type', 'reference_id'])]
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], condition=~models.Q(idempotency_key=''), name='uniq_cash_movement_idempo_company')
        ]
