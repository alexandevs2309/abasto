import pytest
from rest_framework.test import APIClient
from apps.tenancy.models import Company
from apps.identity.models import User, Membership
from apps.audit.models import AuditLog


@pytest.mark.django_db
def test_audit_logs_are_tenant_scoped():
    c1 = Company.objects.create(name="A")
    c2 = Company.objects.create(name="B")
    u1 = User.objects.create_user(username="u1", password="pass12345")
    u2 = User.objects.create_user(username="u2", password="pass12345")
    Membership.objects.create(user=u1, company=c1, role=Membership.ROLE_ADMIN)
    Membership.objects.create(user=u2, company=c2, role=Membership.ROLE_ADMIN)
    AuditLog.objects.create(company=c1, action="x", entity_type="X", entity_id="1")
    AuditLog.objects.create(company=c2, action="y", entity_type="Y", entity_id="2")

    client = APIClient()
    client.force_authenticate(user=u1)
    res = client.get("/api/v1/audit-logs/")
    assert res.status_code == 200
    data=res.json(); rows=data['results'] if isinstance(data,dict) and 'results' in data else data; actions = {r["action"] for r in rows}
    assert "x" in actions
    assert "y" not in actions
