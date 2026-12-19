import uuid
from django.db import models


class Device(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='devices')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, null=True, blank=True, related_name='devices')
    name = models.CharField(max_length=120)
    is_active = models.BooleanField(default=True)
    registered_by = models.ForeignKey('identity.User', on_delete=models.PROTECT, null=True, blank=True, related_name='registered_devices')
    last_seen_at = models.DateTimeField(null=True, blank=True)
    app_version = models.CharField(max_length=32, blank=True)
    token_hash = models.CharField(max_length=128, blank=True, default='')
    token_hint = models.CharField(max_length=16, blank=True, default='')
    revoked_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'sync_device'
        indexes = [
            models.Index(fields=['company', 'is_active']),
        ]

    def __str__(self):
        return f'{self.name} ({self.company_id})'


class SyncOutbox(models.Model):
    STATUS_PENDING = 'PENDING'
    STATUS_SENT = 'SENT'
    STATUS_FAILED = 'FAILED'
    STATUS_BLOCKED = 'BLOCKED'
    STATUS_CHOICES = [(STATUS_PENDING,'Pending'),(STATUS_SENT,'Sent'),(STATUS_FAILED,'Failed'),(STATUS_BLOCKED,'Blocked')]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='sync_outbox')
    branch = models.ForeignKey('tenancy.Branch', on_delete=models.PROTECT, null=True, blank=True, related_name='sync_outbox')
    device = models.ForeignKey(Device, on_delete=models.PROTECT, null=True, blank=True, related_name='outbox_events')
    entity_type = models.CharField(max_length=64)
    entity_id = models.CharField(max_length=64)
    event_type = models.CharField(max_length=64)
    schema_version = models.PositiveSmallIntegerField(default=1)
    payload = models.JSONField(default=dict)
    payload_hash = models.CharField(max_length=64, blank=True)
    idempotency_key = models.CharField(max_length=96)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_PENDING)
    attempts = models.PositiveIntegerField(default=0)
    last_error = models.TextField(blank=True)
    last_attempt_at = models.DateTimeField(null=True, blank=True)
    occurred_at = models.DateTimeField(null=True, blank=True)
    available_at = models.DateTimeField(auto_now_add=True)
    created_at = models.DateTimeField(auto_now_add=True)
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'sync_outbox'
        indexes = [
            models.Index(fields=['status', 'available_at']),
            models.Index(fields=['company', 'created_at']),
            models.Index(fields=['entity_type', 'entity_id']),
            models.Index(fields=['company', 'device', 'created_at']),
        ]
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], name='uq_sync_outbox_company_idem')
        ]


class SyncInbox(models.Model):
    STATUS_PROCESSED = 'PROCESSED'
    STATUS_DUPLICATE = 'DUPLICATE'
    STATUS_FAILED = 'FAILED'
    STATUS_REJECTED = 'REJECTED'
    STATUS_CHOICES = [(STATUS_PROCESSED,'Processed'),(STATUS_DUPLICATE,'Duplicate'),(STATUS_FAILED,'Failed'),(STATUS_REJECTED,'Rejected')]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company = models.ForeignKey('tenancy.Company', on_delete=models.PROTECT, related_name='sync_inbox')
    device = models.ForeignKey(Device, on_delete=models.PROTECT, null=True, blank=True, related_name='inbox_events')
    source_node = models.CharField(max_length=64, blank=True)
    event_type = models.CharField(max_length=64)
    schema_version = models.PositiveSmallIntegerField(default=1)
    entity_type = models.CharField(max_length=64, blank=True)
    entity_id = models.CharField(max_length=64, blank=True)
    payload = models.JSONField(default=dict)
    payload_hash = models.CharField(max_length=64, blank=True)
    idempotency_key = models.CharField(max_length=96)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_PROCESSED)
    error = models.TextField(blank=True)
    processed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'sync_inbox'
        constraints = [
            models.UniqueConstraint(fields=['company', 'idempotency_key'], name='uq_sync_inbox_company_idem')
        ]
        indexes = [
            models.Index(fields=['company', 'processed_at']),
            models.Index(fields=['company', 'device', 'processed_at']),
        ]
