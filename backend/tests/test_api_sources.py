"""
Testes de API — DataSourceViewSet
GET /api/sources/          (público)
POST /api/sources/         (requer auth)
POST /api/sources/{id}/ingest/ (requer auth)
"""
import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from lakehouse.models import DataSource

User = get_user_model()


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def auth_client(db):
    user = User.objects.create_user(username="tester", password="pass123")
    token = RefreshToken.for_user(user)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return client


@pytest.fixture
def sample_source(db):
    return DataSource.objects.create(
        name="test-source",
        display_name="Test Source",
        source_type="csv",
        config={"content": "id,name\n1,Ana"},
    )


@pytest.mark.django_db
def test_list_sources_publico(api_client):
    """GET /api/sources/ sem auth deve retornar 200."""
    resp = api_client.get("/api/sources/")
    assert resp.status_code == 200
    # ModelViewSet usa paginação — resposta pode ser lista ou envelope {count, results}
    data = resp.data
    assert isinstance(data, (list, dict))


@pytest.mark.django_db
def test_create_source_requer_auth(api_client):
    """POST /api/sources/ sem token deve retornar 401."""
    payload = {"name": "nova", "display_name": "Nova", "source_type": "csv", "config": {}}
    resp = api_client.post("/api/sources/", payload, format="json")
    assert resp.status_code == 401


@pytest.mark.django_db
def test_create_source_com_auth(auth_client):
    """POST /api/sources/ com JWT válido deve criar e retornar 201."""
    payload = {
        "name": "ibge-test",
        "display_name": "IBGE Teste",
        "source_type": "api",
        "config": {"url": "https://servicodados.ibge.gov.br/api/v1/localidades/estados"},
    }
    resp = auth_client.post("/api/sources/", payload, format="json")
    assert resp.status_code == 201
    assert resp.data["name"] == "ibge-test"
    assert DataSource.objects.filter(name="ibge-test").exists()


@pytest.mark.django_db
def test_retrieve_source_publico(api_client, sample_source):
    """GET /api/sources/{id}/ sem auth deve retornar 200."""
    resp = api_client.get(f"/api/sources/{sample_source.id}/")
    assert resp.status_code == 200
    assert resp.data["name"] == "test-source"


@pytest.mark.django_db
def test_ingest_action_dispara_celery(auth_client, sample_source, mocker):
    """POST /api/sources/{id}/ingest/ deve disparar task e retornar 202."""
    mock_delay = mocker.patch("lakehouse.tasks.run_ingestion_task.delay")
    resp = auth_client.post(f"/api/sources/{sample_source.id}/ingest/")
    assert resp.status_code == 202
    mock_delay.assert_called_once_with(str(sample_source.id))


@pytest.mark.django_db
def test_ingest_action_requer_auth(api_client, sample_source):
    """POST /api/sources/{id}/ingest/ sem auth deve retornar 401."""
    resp = api_client.post(f"/api/sources/{sample_source.id}/ingest/")
    assert resp.status_code == 401
