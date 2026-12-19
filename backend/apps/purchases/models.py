from decimal import Decimal
from django.db import models
from django.core.validators import MinValueValidator
from apps.core.models import UUIDModel, TimeStampedModel


class Supplier(UUIDModel, TimeStampedModel):
    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='suppliers')
    name = models.CharField(max_length=160)
    tax_id = models.CharField(max_length=32, blank=True)
    contact_name = models.CharField(max_length=120, blank=True)
    phone = models.CharField(max_length=40, blank=True)
    email = models.EmailField(blank=True)
    address = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=80, blank=True)
    notes = models.TextField(blank=True)
    payment_terms_days = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'purchases_supplier'
        ordering = ['name']
        indexes = [
            models.Index(fields=['company', 'name']),
            models.Index(fields=['company', 'is_active']),
        ]
        constraints = [
            models.UniqueConstraint(fields=['company', 'name'], name='uq_supplier_company_name'),
            models.UniqueConstraint(fields=['company', 'tax_id'], condition=~models.Q(tax_id=''), name='uq_supplier_company_tax_id'),
        ]

    def __str__(self):
        return self.name


class PurchaseOrder(UUIDModel, TimeStampedModel):
    STATUS_DRAFT = 'DRAFT'
    STATUS_CONFIRMED = 'CONFIRMED'
    STATUS_PARTIAL = 'PARTIALLY_RECEIVED'
    STATUS_RECEIVED = 'RECEIVED'
    STATUS_CANCELLED = 'CANCELLED'
    STATUS_CHOICES = [
        (STATUS_DRAFT, 'Draft'),
        (STATUS_CONFIRMED, 'Confirmed'),
        (STATUS_PARTIAL, 'Partially received'),
        (STATUS_RECEIVED, 'Received'),
        (STATUS_CANCELLED, 'Cancelled'),
    ]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='purchase_orders')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, related_name='purchase_orders')
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name='purchase_orders')
    order_number = models.CharField(max_length=32)
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default=STATUS_DRAFT)
    expected_date = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    created_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, related_name='purchase_orders_created')
    confirmed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    idempotency_key = models.CharField(max_length=96, blank=True)

    class Meta:
        db_table = 'purchases_purchase_order'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['company', 'created_at']),
            models.Index(fields=['company', 'supplier']),
            models.Index(fields=['company', 'status']),
        ]
        constraints = [
            models.UniqueConstraint(fields=['company', 'order_number'], name='uq_purchase_order_company_number'),
            models.UniqueConstraint(fields=['company', 'idempotency_key'], condition=~models.Q(idempotency_key=''), name='uq_purchase_order_company_idem'),
        ]


class PurchaseOrderLine(UUIDModel):
    order = models.ForeignKey(PurchaseOrder, on_delete=models.CASCADE, related_name='lines')
    product = models.ForeignKey('catalog.Product', on_delete=models.PROTECT, related_name='purchase_order_lines')
    qty_ordered = models.DecimalField(max_digits=12, decimal_places=3, validators=[MinValueValidator(Decimal('0.001'))])
    qty_received = models.DecimalField(max_digits=12, decimal_places=3, default=Decimal('0.000'), validators=[MinValueValidator(Decimal('0.000'))])
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0.00'))])
    line_total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        db_table = 'purchases_purchase_order_line'
        constraints = [
            models.UniqueConstraint(fields=['order', 'product'], name='uq_purchase_order_line_product'),
        ]


class GoodsReceipt(UUIDModel, TimeStampedModel):
    STATUS_POSTED = 'POSTED'
    STATUS_VOIDED = 'VOIDED'
    STATUS_CHOICES = [(STATUS_POSTED, 'Posted'), (STATUS_VOIDED, 'Voided')]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='goods_receipts')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, related_name='goods_receipts')
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name='goods_receipts')
    purchase_order = models.ForeignKey(PurchaseOrder, on_delete=models.PROTECT, related_name='receipts')
    receipt_number = models.CharField(max_length=32)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_POSTED)
    notes = models.TextField(blank=True)
    received_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, related_name='goods_receipts_received')
    idempotency_key = models.CharField(max_length=96)

    class Meta:
        db_table = 'purchases_goods_receipt'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['company', 'created_at']),
            models.Index(fields=['company', 'purchase_order']),
        ]
        constraints = [
            models.UniqueConstraint(fields=['company', 'receipt_number'], name='uq_goods_receipt_company_number'),
            models.UniqueConstraint(fields=['company', 'idempotency_key'], name='uq_goods_receipt_company_idem'),
        ]


class GoodsReceiptLine(UUIDModel):
    receipt = models.ForeignKey(GoodsReceipt, on_delete=models.CASCADE, related_name='lines')
    purchase_order_line = models.ForeignKey(PurchaseOrderLine, on_delete=models.PROTECT, related_name='receipt_lines')
    product = models.ForeignKey('catalog.Product', on_delete=models.PROTECT, related_name='goods_receipt_lines')
    qty_received = models.DecimalField(max_digits=12, decimal_places=3, validators=[MinValueValidator(Decimal('0.001'))])
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        db_table = 'purchases_goods_receipt_line'


class SupplierPayable(UUIDModel, TimeStampedModel):
    STATUS_OPEN = 'OPEN'
    STATUS_PARTIAL = 'PARTIAL'
    STATUS_PAID = 'PAID'
    STATUS_VOIDED = 'VOIDED'
    STATUS_CHOICES = [(STATUS_OPEN,'Open'),(STATUS_PARTIAL,'Partial'),(STATUS_PAID,'Paid'),(STATUS_VOIDED,'Voided')]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='supplier_payables')
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name='payables')
    source_type = models.CharField(max_length=32, blank=True)
    source_id = models.CharField(max_length=64, blank=True)
    invoice_number = models.CharField(max_length=64, blank=True)
    issue_date = models.DateField(null=True, blank=True)
    due_date = models.DateField(null=True, blank=True)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_OPEN)
    notes = models.TextField(blank=True)

    class Meta:
        db_table = 'purchases_supplier_payable'
        indexes = [
            models.Index(fields=['company', 'supplier', 'status']),
            models.Index(fields=['company', 'due_date']),
        ]
        constraints = [
            models.UniqueConstraint(fields=['company', 'source_type', 'source_id'], condition=~models.Q(source_type='') & ~models.Q(source_id=''), name='uq_supplier_payable_source')
        ]


class SupplierPayableEntry(UUIDModel):
    TYPE_DEBIT = 'DEBIT'
    TYPE_CREDIT = 'CREDIT'
    TYPE_CHOICES = [(TYPE_DEBIT,'Debit'),(TYPE_CREDIT,'Credit')]

    payable = models.ForeignKey(SupplierPayable, on_delete=models.PROTECT, related_name='entries')
    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='supplier_payable_entries')
    entry_type = models.CharField(max_length=16, choices=TYPE_CHOICES)
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    reference_type = models.CharField(max_length=64, blank=True)
    reference_id = models.CharField(max_length=64, blank=True)
    note = models.CharField(max_length=255, blank=True)
    created_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, null=True, blank=True)
    idempotency_key = models.CharField(max_length=96)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'purchases_supplier_payable_entry'
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], name='uq_supplier_payable_entry_idem')
        ]
        indexes = [models.Index(fields=['payable', 'created_at'])]


class SupplierPayment(UUIDModel, TimeStampedModel):
    METHOD_CASH = 'CASH'
    METHOD_TRANSFER = 'TRANSFER'
    METHOD_CARD = 'CARD'
    METHOD_OTHER = 'OTHER'
    METHOD_CHOICES = [(METHOD_CASH,'Cash'),(METHOD_TRANSFER,'Transfer'),(METHOD_CARD,'Card'),(METHOD_OTHER,'Other')]
    STATUS_POSTED = 'POSTED'
    STATUS_VOIDED = 'VOIDED'
    STATUS_CHOICES = [(STATUS_POSTED,'Posted'),(STATUS_VOIDED,'Voided')]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='supplier_payments')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, related_name='supplier_payments')
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name='payments')
    cash_session = models.ForeignKey('cash.CashSession', on_delete=models.PROTECT, null=True, blank=True, related_name='supplier_payments')
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    method = models.CharField(max_length=16, choices=METHOD_CHOICES, default=METHOD_CASH)
    reference = models.CharField(max_length=64, blank=True)
    notes = models.TextField(blank=True)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_POSTED)
    created_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, related_name='supplier_payments_created')
    idempotency_key = models.CharField(max_length=96)

    class Meta:
        db_table = 'purchases_supplier_payment'
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], name='uq_supplier_payment_company_idem')
        ]
        indexes = [models.Index(fields=['company', 'supplier', 'created_at'])]


class SupplierPaymentAllocation(UUIDModel):
    payment = models.ForeignKey(SupplierPayment, on_delete=models.CASCADE, related_name='allocations')
    payable = models.ForeignKey(SupplierPayable, on_delete=models.PROTECT, related_name='allocations')
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])

    class Meta:
        db_table = 'purchases_supplier_payment_allocation'
        constraints = [
            models.UniqueConstraint(fields=['payment', 'payable'], name='uq_supplier_payment_allocation')
        ]
