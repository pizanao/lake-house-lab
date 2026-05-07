"""
Testes unitários para lakehouse.query_agent.engine.
"""
import json

import pytest

from lakehouse.llm.providers import LLMResponse


# ──────────────────────────────────────────────
# ask()
# ──────────────────────────────────────────────


def _mock_provider(mocker, sql: str, explanation: str = "Explicação", chart_type: str = "table"):
    """Configura mock do LLMProvider para retornar resposta JSON válida."""
    content = json.dumps({"sql": sql, "explanation": explanation, "chart_type": chart_type})
    mock_response = LLMResponse(content=content, input_tokens=100, output_tokens=50)

    mock_provider = mocker.MagicMock()
    mock_provider.generate.return_value = mock_response

    mocker.patch(
        "lakehouse.query_agent.engine.get_llm_provider",
        return_value=mock_provider,
    )
    return mock_provider


def test_ask_retorna_estrutura_completa(bronze_parquet, mocker):
    """ask() deve retornar sql, explanation, chart_type, columns, rows, tokens_used."""
    _mock_provider(mocker, "SELECT id, name FROM bronze_employees LIMIT 10")

    from lakehouse.query_agent.engine import ask

    result = ask("Mostre id e nome dos funcionários")

    assert "sql" in result
    assert "explanation" in result
    assert "chart_type" in result
    assert "columns" in result
    assert "rows" in result
    assert result["tokens_used"] == 150


def test_ask_executa_sql_no_duckdb(bronze_parquet, mocker):
    """ask() deve executar o SQL gerado e retornar rows reais."""
    _mock_provider(mocker, "SELECT * FROM bronze_employees")

    from lakehouse.query_agent.engine import ask

    result = ask("Liste todos os funcionários")

    assert result["row_count"] == 3
    assert "name" in result["columns"]
    assert result["error"] == ""


def test_ask_sql_vazio_nao_executa(tmp_lakehouse, mocker):
    """Se o LLM retornar sql vazio, ask() não tenta executar."""
    _mock_provider(mocker, "", "Não consigo responder", "none")

    from lakehouse.query_agent.engine import ask

    result = ask("Pergunta sem sentido")

    assert result["sql"] == ""
    assert result["rows"] == []
    assert result["chart_type"] == "none"


def test_ask_json_invalido_retorna_erro(tmp_lakehouse, mocker):
    """Se o LLM retornar texto inválido (não-JSON), ask() retorna erro graciosamente."""
    mock_response = LLMResponse(content="Não sei responder isso.", input_tokens=80, output_tokens=20)
    mock_provider = mocker.MagicMock()
    mock_provider.generate.return_value = mock_response
    mocker.patch(
        "lakehouse.query_agent.engine.get_llm_provider",
        return_value=mock_provider,
    )

    from lakehouse.query_agent.engine import ask

    result = ask("Texto que gera resposta inválida")

    assert result["sql"] == ""
    assert "error" in result


def test_ask_markdown_json_e_parseado(bronze_parquet, mocker):
    """ask() deve remover delimitadores ```json ... ``` antes de parsear."""
    sql = "SELECT COUNT(*) AS total FROM bronze_employees"
    raw_text = f"```json\n{json.dumps({'sql': sql, 'explanation': 'Conta linhas', 'chart_type': 'none'})}\n```"

    mock_response = LLMResponse(content=raw_text, input_tokens=90, output_tokens=30)
    mock_provider = mocker.MagicMock()
    mock_provider.generate.return_value = mock_response
    mocker.patch(
        "lakehouse.query_agent.engine.get_llm_provider",
        return_value=mock_provider,
    )

    from lakehouse.query_agent.engine import ask

    result = ask("Quantas linhas tem?")
    assert result["sql"] == sql


def test_ask_com_history_injeta_contexto(tmp_lakehouse, mocker):
    """ask() com history deve injetar o contexto das trocas anteriores no user_message."""
    history = [
        {"question": "Quantos municípios por região?", "sql": "SELECT regiao, COUNT(*) FROM cities GROUP BY regiao", "explanation": "Conta por região"},
        {"question": "E por estado?", "sql": "SELECT estado, COUNT(*) FROM cities GROUP BY estado", "explanation": "Conta por estado"},
    ]

    content = json.dumps({"sql": "SELECT 1", "explanation": "Teste", "chart_type": "none"})
    mock_response = LLMResponse(content=content, input_tokens=100, output_tokens=50)
    mock_provider = mocker.MagicMock()
    mock_provider.generate.return_value = mock_response
    mocker.patch(
        "lakehouse.query_agent.engine.get_llm_provider",
        return_value=mock_provider,
    )

    from lakehouse.query_agent.engine import ask

    ask("Qual é o total geral?", history=history)

    # Verifica que generate foi chamado com user_message contendo o histórico
    call_kwargs = mock_provider.generate.call_args
    user_message = call_kwargs.kwargs.get("user_message") or call_kwargs.args[1]

    assert "Contexto da conversa anterior" in user_message
    assert "Quantos municípios por região?" in user_message
    assert "E por estado?" in user_message
    assert "Pergunta atual" in user_message
    assert "Qual é o total geral?" in user_message


def test_ask_retry_em_json_invalido(tmp_lakehouse, mocker):
    """ask() deve tentar uma segunda chamada ao LLM quando o primeiro JSON é inválido."""
    valid_content = json.dumps({"sql": "", "explanation": "Corrigido", "chart_type": "none"})

    first_response = LLMResponse(content="Isso não é JSON válido!", input_tokens=80, output_tokens=20)
    second_response = LLMResponse(content=valid_content, input_tokens=60, output_tokens=30)

    mock_provider = mocker.MagicMock()
    mock_provider.generate.side_effect = [first_response, second_response]
    mocker.patch(
        "lakehouse.query_agent.engine.get_llm_provider",
        return_value=mock_provider,
    )

    from lakehouse.query_agent.engine import ask

    result = ask("Pergunta qualquer")

    # LLM deve ter sido chamado 2 vezes
    assert mock_provider.generate.call_count == 2

    # O segundo call deve conter a mensagem de correção
    second_call_kwargs = mock_provider.generate.call_args_list[1]
    retry_user_message = second_call_kwargs.kwargs.get("user_message") or second_call_kwargs.args[1]
    assert "malformado" in retry_user_message

    # Resultado deve refletir o parse da segunda chamada
    assert result.get("error") != "JSON parse error"
    assert result["explanation"] == "Corrigido"
