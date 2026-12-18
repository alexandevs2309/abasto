import pytest
from rest_framework.test import APIClient
from apps.identity.models import User
from apps.audit.models import AuditLog


@pytest.mark.django_db
def test_login_and_me():
    User.objects.create_user(username="demo", password="pass12345")
    client = APIClient()
    login = client.post("/api/v1/auth/login/", {"username": "demo", "password": "pass12345"}, format="json")
    assert login.status_code == 200
    token = login.json()["token"]
    assert token

    client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
    me = client.get("/api/v1/auth/me/")
    assert me.status_code == 200
    assert me.json()["user"]["username"] == "demo"


@pytest.mark.django_db
def test_company_create_bootstraps_owner_and_audit():
    user = User.objects.create_user(username="owner1", password="pass12345")
    client = APIClient()
    client.force_authenticate(user=user)
    res = client.post("/api/v1/companies/", {"name": "Colmado Uno", "business_type": "colmado"}, format="json")
    assert res.status_code == 201
    assert res.json()["business_type"] == "colmado"
    company_id = res.json()["id"]

    # owner membership auto-created
    me = client.get("/api/v1/auth/me/")
    roles = [(m["company_id"], m["role"]) for m in me.json()["memberships"]]
    assert (company_id, "owner") in roles

    # audit log exists
    assert AuditLog.objects.filter(action="company.create", entity_id=company_id).exists()
