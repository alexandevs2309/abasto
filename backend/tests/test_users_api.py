import pytest
from rest_framework.test import APIClient
from apps.tenancy.models import Company
from apps.identity.models import User, Membership


@pytest.mark.django_db
def test_users_are_scoped_to_shared_company():
    c1 = Company.objects.create(name='A')
    c2 = Company.objects.create(name='B')
    u1 = User.objects.create_user(username='u1', password='pass12345')
    u2 = User.objects.create_user(username='u2', password='pass12345')
    u3 = User.objects.create_user(username='u3', password='pass12345')
    Membership.objects.create(user=u1, company=c1, role='admin')
    Membership.objects.create(user=u2, company=c1, role='cashier')
    Membership.objects.create(user=u3, company=c2, role='admin')

    client = APIClient()
    client.force_authenticate(user=u1)
    res = client.get('/api/v1/users/')
    assert res.status_code == 200
    data=res.json(); rows=data['results'] if isinstance(data,dict) and 'results' in data else data; usernames = {u['username'] for u in rows}
    assert 'u1' in usernames and 'u2' in usernames
    assert 'u3' not in usernames
