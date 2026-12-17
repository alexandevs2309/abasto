from decimal import Decimal
from django.db import models
from django.core.validators import MinValueValidator
from apps.core.models import UUIDModel, TimeStampedModel


class SaleSequence(models.Model):
    """Secuencia transaccional por empresa para numeración de ventas."""
    company = models.OneToOneField('tenancy.Company', on_delete=models.PROTECT, related_name='sale_sequence')
    last_value = models.BigIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'sales_sale_sequence'


class Sale(UUIDModel, TimeStampedModel):
    STATUS_DRAFT = 'DRAFT'
    STATUS_CONFIRMED = 'CONFIRMED'
    STATUS_VOIDED = 'VOIDED'
    STATUS_CHOICES = [(STATUS_DRAFT, 'Draft'), (STATUS_CONFIRMED, 'Confirmed'), (STATUS_VOIDED, 'Voided')]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='sales')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, related_name='sales')
    terminal = models.ForeignKey('cash.Terminal', on_delete=models.PROTECT, related_name='sales')
    cash_session = models.ForeignKey('cash.CashSession', on_delete=models.PROTECT, related_name='sales')
    created_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, related_name='sales_created')
    customer = models.ForeignKey('customers.Customer', on_delete=models.PROTECT, null=True, blank=True, related_name='sales')
    sale_number = models.CharField(max_length=32)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_DRAFT)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    discount_total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    tax_total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    amount_paid = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    change_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    currency_code = models.CharField(max_length=3, default='DOP')
    notes = models.TextField(blank=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    voided_at = models.DateTimeField(null=True, blank=True)
    idempotency_key = models.CharField(max_length=96)
    idempotency_hash = models.CharField(max_length=64, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=['company', 'branch', 'created_at']),
            models.Index(fields=['company', 'status']),
            models.Index(fields=['cash_session', 'created_at']),
        ]
        constraints = [
            models.UniqueConstraint(fields=['company', 'sale_number'], name='uniq_sale_number_company'),
            models.UniqueConstraint(fields=['company', 'idempotency_key'], condition=~models.Q(idempotency_key=''), name='uniq_sale_idempo_company'),
        ]

    def __str__(self):
        return self.sale_number


class SaleLine(UUIDModel):
    sale = models.ForeignKey(Sale, on_delete=models.PROTECT, related_name='lines')
    product = models.ForeignKey('catalog.Product', on_delete=models.PROTECT, related_name='sale_lines')
    sku = models.CharField(max_length=64)
    product_name = models.CharField(max_length=200)
    quantity = models.DecimalField(max_digits=12, decimal_places=3, validators=[MinValueValidator(Decimal('0.001'))])
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.00'))])
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0.00'))])
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'))
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    line_total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        indexes = [models.Index(fields=['sale'])]

    def __str__(self):
        return f'{self.sale_id} {self.sku}'


class Payment(UUIDModel, TimeStampedModel):
    METHOD_CASH = 'CASH'
    METHOD_CARD = 'CARD'
    METHOD_TRANSFER = 'TRANSFER'
    METHOD_CREDIT = 'CREDIT'
    METHOD_OTHER = 'OTHER'
    METHOD_CHOICES = [(METHOD_CASH, 'Cash'), (METHOD_CARD, 'Card'), (METHOD_TRANSFER, 'Transfer'), (METHOD_CREDIT, 'Credit'), (METHOD_OTHER, 'Other')]

    STATUS_POSTED = 'POSTED'
    STATUS_VOIDED = 'VOIDED'
    STATUS_CHOICES = [(STATUS_POSTED, 'Posted'), (STATUS_VOIDED, 'Voided')]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='payments')
    sale = models.ForeignKey(Sale, on_delete=models.PROTECT, related_name='payments')
    method = models.CharField(max_length=16, choices=METHOD_CHOICES)
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    reference = models.CharField(max_length=120, blank=True)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_POSTED)
    idempotency_key = models.CharField(max_length=96, blank=True)

    class Meta:
        indexes = [models.Index(fields=['company', 'sale'])]
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], condition=~models.Q(idempotency_key=''), name='uniq_payment_idempo_company')
        ]


class SaleReturn(UUIDModel, TimeStampedModel):
    STATUS_COMPLETED = 'COMPLETED'
    STATUS_CHOICES = [(STATUS_COMPLETED, 'Completed')]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='sale_returns')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, related_name='sale_returns')
    sale = models.ForeignKey(Sale, on_delete=models.PROTECT, related_name='returns')
    cash_session = models.ForeignKey('cash.CashSession', on_delete=models.PROTECT, related_name='sale_returns')
    created_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, related_name='sale_returns_created')
    reason = models.CharField(max_length=255)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_COMPLETED)
    total_refund = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    idempotency_key = models.CharField(max_length=96)
    idempotency_hash = models.CharField(max_length=64, blank=True)

    class Meta:
        indexes = [models.Index(fields=['company', 'sale']), models.Index(fields=['company', 'created_at'])]
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], condition=~models.Q(idempotency_key=''), name='uniq_return_idempo_company')
        ]


class SaleReturnLine(UUIDModel):
    sale_return = models.ForeignKey(SaleReturn, on_delete=models.PROTECT, related_name='lines')
    sale_line = models.ForeignKey(SaleLine, on_delete=models.PROTECT, related_name='return_lines')
    product = models.ForeignKey('catalog.Product', on_delete=models.PROTECT)
    quantity = models.DecimalField(max_digits=12, decimal_places=3, validators=[MinValueValidator(Decimal('0.001'))])
    refund_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        indexes = [models.Index(fields=['sale_return']), models.Index(fields=['sale_line'])]
