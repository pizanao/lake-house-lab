"""
Testes de API — QueryView e QueryHistoryView
POST /api/query/         (requer auth)
GET  /api/query/history/ (público)
"""
import json

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from lakehouse.llm.providers import LLMResponse
from lakehouse.models import QuerySession

User = get_user_model()


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def auth_client(db):
    user = User.objects.create_user(username="querier", password="pass123")
    token = RefreshToken.for_user(user)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return client


def _mock_llm(mocker, sql: str, chart_type: str = "table"):
    content = json.dumps({"sql": sql, "explanation": "Explicação de teste", "chart_type": chart_type})
    mock_response = LLMResponse(content=content, input_tokens=50, output_tokens=30)
    mock_provider = mocker.MagicMock()
    mock_provider.generate.return_value = mock_response
    mocker.patch("lakehouse.query_agent.engine.get_llm_provider", return_value=mock_provider)


@pytest.mark.django_db
def test_query_requer_auth(api_client):
    """POST /api/query/ sem token deve retornar 401."""
    resp = api_client.post("/api/query/", {"question": "Quantas linhas?"}, format="json")
    assert resp.status_code == 401


@pytest.mark.django_db
def test_query_retorna_sql_e_resultado(auth_client, bronze_parquet, mocker):
    """POST /api/query/ com pergunta deve retornar sessão com SQL e resultado."""
    _mock_llm(mocker, "SELECT COUNT(*) AS total FROM bronze_employees", chart_type="none")

    resp = auth_client.post("/api/query/", {"question": "Quantos funcionários?"}, format="json")

    assert resp.status_code == 200
    assert resp.data["generated_sql"] != ""
    assert resp.data["user_question"] == "Quantos funcionários?"
    assert resp.data["chart_type"] == "none"
    assert QuerySession.objects.filter(user_question="Quantos funcionários?").exists()


@pytest.mark.django_db
def test_query_persiste_session(auth_client, bronze_parquet, mocker):
    """POST /api/query/ deve persistir QuerySession no banco."""
    _mock_llm(mocker, "SELECT id, name FROM bronze_employees LIMIT 10")
    assert QuerySession.objects.count() == 0

    auth_client.post("/api/query/", {"question": "Mostre os funcionários"}, format="json")

    assert QuerySession.objects.count() == 1
    session = QuerySession.objects.first()
    assert "bronze_employees" in session.generated_sql


@pytest.mark.django_db
def test_query_history_publico(api_client, db):
    """GET /api/query/history/ sem auth deve retornar 200 com lista."""
    resp = api_client.get("/api/query/history/")
    assert resp.status_code == 200
    assert isinstance(resp.data, list)


@pytest.mark.django_db
def test_query_history_retorna_sessions(api_client, db):
    """GET /api/query/history/ deve retornar as sessões mais recentes."""
    QuerySession.objects.create(
        user_question="Pergunta 1",
        generated_sql="SELECT 1",
        result_columns=[],
        result_preview=[],
    )
    resp = api_client.get("/api/query/history/")
    assert resp.status_code == 200
    assert len(resp.data) == 1
    assert resp.data[0]["user_question"] == "Pergunta 1"
