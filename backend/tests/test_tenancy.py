import pytest
from apps.tenancy.models import Company, Branch
from apps.identity.models import User, Membership


@pytest.mark.django_db
def test_company_branch_and_membership_scope():
    c1 = Company.objects.create(name="Colmado A")
    c2 = Company.objects.create(name="Colmado B")
    b1 = Branch.objects.create(company=c1, code="S1", name="Sucursal 1")
    Branch.objects.create(company=c2, code="S1", name="Sucursal 1")

    user = User.objects.create_user(username="cajero1", password="pass12345")
    Membership.objects.create(user=user, company=c1, branch=b1, role=Membership.ROLE_CASHIER)

    assert Company.objects.count() == 2
    assert Branch.objects.filter(company=c1).count() == 1
    assert Membership.objects.filter(company=c1, user=user).count() == 1
    assert Membership.objects.filter(company=c2, user=user).count() == 0
