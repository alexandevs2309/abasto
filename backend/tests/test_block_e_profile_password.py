import pytest
from rest_framework.test import APIClient
from apps.identity.models import User, Membership
from apps.tenancy.models import Company


@pytest.mark.django_db
def test_me_includes_capabilities_and_profile_fields():
    company = Company.objects.create(name='CapCo')
    user = User.objects.create_user(username='capuser', password='pass12345', email='a@b.com', first_name='A', last_name='B')
    Membership.objects.create(user=user, company=company, role=Membership.ROLE_OWNER)
    client = APIClient(); client.force_authenticate(user=user)
    res = client.get('/api/v1/auth/me/')
    assert res.status_code == 200
    data = res.json()
    assert 'capabilities' in data
    assert 'manage_users' in data['capabilities']
    assert data['user']['first_name'] == 'A'


@pytest.mark.django_db
def test_profile_update():
    company = Company.objects.create(name='ProfCo')
    user = User.objects.create_user(username='prof', password='pass12345')
    Membership.objects.create(user=user, company=company, role=Membership.ROLE_CASHIER)
    client = APIClient(); client.force_authenticate(user=user)
    res = client.patch('/api/v1/auth/profile/', {'first_name': 'Juan', 'last_name': 'Perez', 'email': 'j@p.com'}, format='json')
    assert res.status_code == 200
    user.refresh_from_db()
    assert user.first_name == 'Juan'


@pytest.mark.django_db
def test_change_password_success_and_wrong_current():
    user = User.objects.create_user(username='pwuser', password='pass12345')
    client = APIClient(); client.force_authenticate(user=user)
    bad = client.post('/api/v1/auth/change-password/', {'current_password': 'nope', 'new_password': 'Newpass12345!'}, format='json')
    assert bad.status_code == 400
    ok = client.post('/api/v1/auth/change-password/', {'current_password': 'pass12345', 'new_password': 'Newpass12345!'}, format='json')
    assert ok.status_code == 200
    user.refresh_from_db()
    assert user.check_password('Newpass12345!')


@pytest.mark.django_db
def test_user_patch_requires_manage_role():
    company = Company.objects.create(name='UPCo')
    owner = User.objects.create_user(username='owner_up', password='pass12345')
    cashier = User.objects.create_user(username='cashier_up', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    Membership.objects.create(user=cashier, company=company, role=Membership.ROLE_CASHIER)
    client = APIClient(); client.force_authenticate(user=cashier)
    res = client.patch(f'/api/v1/users/{owner.id}/', {'first_name': 'X'}, format='json')
    assert res.status_code == 403
    client.force_authenticate(user=owner)
    res2 = client.patch(f'/api/v1/users/{cashier.id}/', {'first_name': 'X'}, format='json')
    assert res2.status_code == 200
