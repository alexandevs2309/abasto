import pytest
from rest_framework.test import APIClient
from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership


@pytest.mark.django_db
def test_unauthenticated_health_is_public_but_companies_requires_auth():
    client = APIClient()
    health = client.get("/api/v1/health/")
    companies = client.get("/api/v1/companies/")
    assert health.status_code == 200
    assert companies.status_code in (401, 403)


@pytest.mark.django_db
def test_user_cannot_see_other_company_or_branches():
    c1 = Company.objects.create(name="A")
    c2 = Company.objects.create(name="B")
    Branch.objects.create(company=c1, code="A1", name="A1")
    Branch.objects.create(company=c2, code="B1", name="B1")

    u = User.objects.create_user(username="u1", password="pass12345")
    Membership.objects.create(user=u, company=c1, role=Membership.ROLE_ADMIN)

    client = APIClient()
    client.force_authenticate(user=u)

    companies = client.get("/api/v1/companies/")
    assert companies.status_code == 200
    data = companies.json()
    items = data["results"] if isinstance(data, dict) and "results" in data else data
    ids = {item["id"] for item in items}
    assert str(c1.id) in ids
    assert str(c2.id) not in ids

    branches = client.get("/api/v1/branches/")
    assert branches.status_code == 200
    bdata = branches.json()
    bitems = bdata["results"] if isinstance(bdata, dict) and "results" in bdata else bdata
    branch_company_ids = {item["company"] for item in bitems}
    assert str(c1.id) in branch_company_ids
    assert str(c2.id) not in branch_company_ids


@pytest.mark.django_db
def test_user_cannot_create_branch_in_other_company():
    c1 = Company.objects.create(name="A")
    c2 = Company.objects.create(name="B")
    u = User.objects.create_user(username="u2", password="pass12345")
    Membership.objects.create(user=u, company=c1, role=Membership.ROLE_ADMIN)

    client = APIClient()
    client.force_authenticate(user=u)
    res = client.post("/api/v1/branches/", {"company": str(c2.id), "code": "X", "name": "X"}, format="json")
    assert res.status_code == 403
    assert Branch.objects.filter(company=c2).count() == 0
