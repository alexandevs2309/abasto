import uuid
from django.db import models


class SyncOutbox(models.Model):
    STATUS_PENDING = 'PENDING'
    STATUS_SENT = 'SENT'
    STATUS_FAILED = 'FAILED'
    STATUS_CHOICES = [(STATUS_PENDING,'Pending'),(STATUS_SENT,'Sent'),(STATUS_FAILED,'Failed')]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='sync_outbox')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, null=True, blank=True, related_name='sync_outbox')
    entity_type = models.CharField(max_length=64)
    entity_id = models.CharField(max_length=64)
    event_type = models.CharField(max_length=64)
    payload = models.JSONField(default=dict)
    idempotency_key = models.CharField(max_length=96)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_PENDING)
    attempts = models.PositiveIntegerField(default=0)
    last_error = models.TextField(blank=True)
    available_at = models.DateTimeField(auto_now_add=True)
    created_at = models.DateTimeField(auto_now_add=True)
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'sync_outbox'
        indexes = [
            models.Index(fields=['status', 'available_at']),
            models.Index(fields=['company', 'created_at']),
            models.Index(fields=['entity_type', 'entity_id']),
        ]
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], name='uq_sync_outbox_company_idem')
        ]


class SyncInbox(models.Model):
    STATUS_PROCESSED = 'PROCESSED'
    STATUS_DUPLICATE = 'DUPLICATE'
    STATUS_FAILED = 'FAILED'
    STATUS_CHOICES = [(STATUS_PROCESSED,'Processed'),(STATUS_DUPLICATE,'Duplicate'),(STATUS_FAILED,'Failed')]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='sync_inbox')
    source_node = models.CharField(max_length=64, blank=True)
    event_type = models.CharField(max_length=64)
    entity_type = models.CharField(max_length=64, blank=True)
    entity_id = models.CharField(max_length=64, blank=True)
    payload = models.JSONField(default=dict)
    idempotency_key = models.CharField(max_length=96)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_PROCESSED)
    error = models.TextField(blank=True)
    processed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'sync_inbox'
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], name='uq_sync_inbox_company_idem')
        ]
