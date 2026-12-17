import pytest
from rest_framework.test import APIClient

from apps.tenancy.models import Company
from apps.identity.models import User, Membership


def setup_env():
    company = Company.objects.create(name='UsersCo')
    owner = User.objects.create_user(username='owner_users', password='pass12345')
    cashier = User.objects.create_user(username='cashier_users', password='pass12345')
    Membership.objects.create(user=owner, company=company, role=Membership.ROLE_OWNER)
    Membership.objects.create(user=cashier, company=company, role=Membership.ROLE_CASHIER)
    return company, owner, cashier


@pytest.mark.django_db
def test_owner_can_create_user():
    company, owner, cashier = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    res = client.post('/api/v1/users/', {
        'username': 'new_user1', 'password': 'pass12345', 'email': 'n@example.com', 'first_name': 'New', 'last_name': 'User'
    }, format='json')
    assert res.status_code == 201
    data = res.json()
    assert data['username'] == 'new_user1'
    assert 'password' not in data
    assert User.objects.filter(username='new_user1').exists()
    u = User.objects.get(username='new_user1')
    assert u.check_password('pass12345')


@pytest.mark.django_db
def test_cashier_cannot_create_user():
    company, owner, cashier = setup_env()
    client = APIClient(); client.force_authenticate(user=cashier)
    res = client.post('/api/v1/users/', {'username': 'bad', 'password': 'pass12345'}, format='json')
    assert res.status_code == 403
    assert not User.objects.filter(username='bad').exists()


@pytest.mark.django_db
def test_create_user_duplicate_username():
    company, owner, cashier = setup_env()
    client = APIClient(); client.force_authenticate(user=owner)
    res = client.post('/api/v1/users/', {'username': 'owner_users', 'password': 'pass12345'}, format='json')
    assert res.status_code == 400


@pytest.mark.django_db
def test_users_list_still_scoped():
    company, owner, cashier = setup_env()
    other = User.objects.create_user(username='outsider_users', password='pass12345')
    client = APIClient(); client.force_authenticate(user=cashier)
    res = client.get('/api/v1/users/')
    assert res.status_code == 200
    usernames = [u['username'] for u in res.json()['results']]
    assert 'owner_users' in usernames
    assert 'cashier_users' in usernames
    assert 'outsider_users' not in usernames
