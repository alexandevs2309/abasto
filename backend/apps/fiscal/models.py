from django.db import models
from apps.core.models import UUIDModel, TimeStampedModel


class FiscalDocument(UUIDModel, TimeStampedModel):
    STATUS_DRAFT = 'DRAFT'
    STATUS_BUILT = 'BUILT'
    STATUS_SIGNED = 'SIGNED'
    STATUS_SENT = 'SENT'
    STATUS_ACCEPTED = 'ACCEPTED'
    STATUS_REJECTED = 'REJECTED'
    STATUS_OBSERVED = 'OBSERVED'
    STATUS_ERROR = 'ERROR'
    STATUS_CHOICES = [
        (STATUS_DRAFT, 'Draft'),
        (STATUS_BUILT, 'Built'),
        (STATUS_SIGNED, 'Signed'),
        (STATUS_SENT, 'Sent'),
        (STATUS_ACCEPTED, 'Accepted'),
        (STATUS_REJECTED, 'Rejected'),
        (STATUS_OBSERVED, 'Observed'),
        (STATUS_ERROR, 'Error'),
    ]

    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='fiscal_documents')
    sale = models.ForeignKey('sales.Sale', on_delete=models.PROTECT, related_name='fiscal_documents')
    engine_document_id = models.CharField(max_length=64, blank=True)
    tipo_documento = models.CharField(max_length=8, default='32')
    encf = models.CharField(max_length=32, blank=True)
    track_id = models.CharField(max_length=64, blank=True)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_DRAFT)
    last_error = models.TextField(blank=True)
    payload_snapshot = models.JSONField(default=dict, blank=True)
    engine_response = models.JSONField(default=dict, blank=True)
    idempotency_key = models.CharField(max_length=96)

    class Meta:
        indexes = [
            models.Index(fields=['company', 'status']),
            models.Index(fields=['sale']),
        ]
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], condition=~models.Q(idempotency_key=''), name='uniq_fiscal_doc_idempo_company'),
        ]

    def __str__(self):
        return f'{self.sale_id} {self.encf or self.status}'


class FiscalConfig(UUIDModel, TimeStampedModel):
    company = models.OneToOneField('tenancy.Company', on_delete=models.PROTECT, related_name='fiscal_config')
    engine_base_url = models.URLField(blank=True)
    engine_token = models.CharField(max_length=255, blank=True)
    tenant_id = models.CharField(max_length=64, blank=True)
    certificate_id = models.CharField(max_length=64, blank=True)
    default_tipo_ecf = models.CharField(max_length=8, default='32')
    enabled = models.BooleanField(default=False)

    # Emisor (DGII)
    rnc_emisor = models.CharField(max_length=11, blank=True)
    razon_social_emisor = models.CharField(max_length=150, blank=True)
    nombre_comercial = models.CharField(max_length=150, blank=True)
    direccion_emisor = models.CharField(max_length=200, blank=True)
    municipio = models.CharField(max_length=100, blank=True)
    provincia = models.CharField(max_length=100, blank=True)
    correo_emisor = models.EmailField(blank=True)

    class Meta:
        db_table = 'fiscal_config'

