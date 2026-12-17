import pytest
from rest_framework.test import APIClient
from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership


@pytest.mark.django_db
def test_cannot_move_branch_to_other_company():
    c1 = Company.objects.create(name='A')
    c2 = Company.objects.create(name='B')
    u = User.objects.create_user(username='u', password='pass12345')
    Membership.objects.create(user=u, company=c1, role=Membership.ROLE_ADMIN)
    Membership.objects.create(user=u, company=c2, role=Membership.ROLE_ADMIN)
    b = Branch.objects.create(company=c1, code='S1', name='S1')

    client = APIClient()
    client.force_authenticate(user=u)
    res = client.patch(f'/api/v1/branches/{b.id}/', {'company': str(c2.id)}, format='json')
    assert res.status_code == 400
    b.refresh_from_db()
    assert b.company_id == c1.id
