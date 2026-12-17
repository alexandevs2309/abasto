import pytest
from rest_framework.test import APIClient
from apps.identity.models import User


@pytest.mark.django_db
def test_openapi_schema_available():
    user = User.objects.create_user(username='u', password='pass12345')
    client = APIClient()
    client.force_authenticate(user=user)
    res = client.get('/api/v1/schema/')
    assert res.status_code == 200
    assert 'openapi' in res.data
