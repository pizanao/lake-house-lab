"""
Testes de segurança — SQL sanitization e rate limiting.
"""
import pytest
from unittest.mock import patch

from lakehouse.catalog.duckdb_connector import _validate_sql, execute_sql


# ─── SQL Sanitization ────────────────────────────────────────────────────────

class TestValidateSql:
    def test_select_valido(self):
        _validate_sql("SELECT * FROM bronze_ibge_cities LIMIT 10")

    def test_select_com_where(self):
        _validate_sql("SELECT city_id, city_name FROM bronze_ibge_cities WHERE state_code = 'SP'")

    def test_select_com_group_by(self):
        _validate_sql("SELECT state_code, COUNT(*) FROM bronze_ibge_cities GROUP BY state_code")

    def test_drop_bloqueado(self):
        with pytest.raises(ValueError, match="DROP"):
            _validate_sql("DROP TABLE bronze_ibge_cities")

    def test_create_bloqueado(self):
        with pytest.raises(ValueError, match="CREATE"):
            _validate_sql("CREATE TABLE malicious AS SELECT 1")

    def test_delete_bloqueado(self):
        with pytest.raises(ValueError, match="DELETE"):
            _validate_sql("DELETE FROM bronze_ibge_cities WHERE 1=1")

    def test_insert_bloqueado(self):
        with pytest.raises(ValueError, match="INSERT"):
            _validate_sql("INSERT INTO bronze_ibge_cities VALUES (1, 'test')")

    def test_update_bloqueado(self):
        with pytest.raises(ValueError, match="UPDATE"):
            _validate_sql("UPDATE bronze_ibge_cities SET nome = 'hack'")

    def test_alter_bloqueado(self):
        with pytest.raises(ValueError, match="ALTER"):
            _validate_sql("ALTER TABLE bronze_ibge_cities ADD COLUMN hack VARCHAR")

    def test_truncate_bloqueado(self):
        with pytest.raises(ValueError, match="TRUNCATE"):
            _validate_sql("TRUNCATE TABLE bronze_ibge_cities")

    def test_multiplos_statements_bloqueado(self):
        with pytest.raises(ValueError, match="múltiplos statements"):
            _validate_sql("SELECT 1; DROP TABLE bronze_ibge_cities")

    def test_statement_terminado_em_ponto_virgula_valido(self):
        # Ponto-e-vírgula apenas no final é ok
        _validate_sql("SELECT * FROM bronze_ibge_cities LIMIT 5;")

    def test_sql_vazio_nao_levanta(self):
        # SQL vazio não deve lançar ValueError (será tratado pelo DuckDB)
        _validate_sql("  ")


class TestExecuteSqlBloqueado:
    def test_drop_retorna_erro_sem_executar(self):
        result = execute_sql("DROP TABLE bronze_ibge_cities")
        assert "error" in result
        assert result["rows"] == []
        assert result["columns"] == []
        assert "DROP" in result["error"].upper() or "não permitida" in result["error"]

    def test_multiplos_statements_retorna_erro(self):
        result = execute_sql("SELECT 1; DROP TABLE x")
        assert "error" in result
        assert "múltiplos" in result["error"]


# ─── Rate Limiting ────────────────────────────────────────────────────────────

from django.contrib.auth.models import User
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken


@pytest.fixture
def user(db):
    return User.objects.create_user(username="throttle_user", password="pass")


@pytest.fixture
def auth_client(user):
    client = APIClient()
    token = RefreshToken.for_user(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return client


@pytest.mark.django_db
class TestRateLimiting:
    def test_query_rate_limit_configurado(self, settings):
        """Verifica que throttle_rates está configurado para query."""
        rates = settings.REST_FRAMEWORK.get("DEFAULT_THROTTLE_RATES", {})
        assert "query" in rates
        assert rates["query"] == "30/min"
