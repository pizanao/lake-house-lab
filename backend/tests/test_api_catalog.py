"""
Testes de API — CatalogViewSet e HealthView
GET /api/catalog/discover/           (público)
GET /api/catalog/{table}/profile/    (público)
GET /api/catalog/schema/             (público)
GET /api/health/                     (público)
"""
import pytest
from rest_framework.test import APIClient


@pytest.fixture
def api_client():
    return APIClient()


@pytest.mark.django_db
def test_catalog_discover_publico(api_client, bronze_parquet):
    """GET /api/catalog/discover/ deve retornar lista de tabelas sem auth."""
    resp = api_client.get("/api/catalog/discover/")
    assert resp.status_code == 200
    assert isinstance(resp.data, list)
    # bronze_employees deve estar presente (criado pelo fixture bronze_parquet)
    names = [t["name"] for t in resp.data]
    assert "bronze_employees" in names


@pytest.mark.django_db
def test_catalog_discover_inclui_schema_info(api_client, bronze_parquet):
    """Cada item de discover deve ter name, type e schema."""
    resp = api_client.get("/api/catalog/discover/")
    assert resp.status_code == 200
    for table in resp.data:
        assert "name" in table
        assert "type" in table
        assert "schema" in table


@pytest.mark.django_db
def test_catalog_profile_retorna_row_count(api_client, bronze_parquet):
    """GET /api/catalog/bronze_employees/profile/ deve retornar row_count."""
    resp = api_client.get("/api/catalog/bronze_employees/profile/")
    assert resp.status_code == 200
    assert resp.data["row_count"] == 3
    assert resp.data["column_count"] == 3


@pytest.mark.django_db
def test_catalog_schema_retorna_colunas(api_client, bronze_parquet):
    """GET /api/catalog/schema/ deve retornar dict com colunas por tabela."""
    resp = api_client.get("/api/catalog/schema/")
    assert resp.status_code == 200
    assert "bronze_employees" in resp.data
    assert "id" in resp.data["bronze_employees"]


@pytest.mark.django_db
def test_health_retorna_ok(api_client, bronze_parquet):
    """GET /api/health/ deve retornar status ok sem auth."""
    resp = api_client.get("/api/health/")
    assert resp.status_code == 200
    assert resp.data["status"] in ("ok", "degraded")
    assert resp.data["duckdb"] == "ok"
    assert "redis" in resp.data
