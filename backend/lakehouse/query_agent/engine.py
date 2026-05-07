"""
LakeHouse Lab — Query Agent (Text-to-SQL)

Traduz perguntas em linguagem natural para SQL usando um provider de LLM configurável.
Schema-aware: injeta schema das tabelas disponíveis no prompt.
"""
import json
import logging
import time

from django.conf import settings

# from backend.lakehouse.catalog.duckdb_connector import list_tables

from lakehouse.catalog.duckdb_connector import execute_sql, list_tables, get_table_schema_expanded
from lakehouse.llm.providers import get_llm_provider

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """Você é um analista de dados especialista em SQL (DuckDB).

O usuário vai fazer perguntas em linguagem natural sobre os dados disponíveis no lakehouse.
Seu trabalho: gerar SQL DuckDB correto que responde à pergunta.

## Regras

1. Responda APENAS com JSON válido no formato:
{
  "sql": "SELECT ...",
  "explanation": "Explicação breve do que o SQL faz.",
  "chart_type": "bar|line|pie|table|none"
}

2. Use apenas as tabelas e colunas listadas no schema fornecido.
3. Sempre adicione LIMIT 100 se não houver GROUP BY/agregação.
4. Use aliases legíveis (ex: AS total_vendas, AS cidade).
5. Para datas, use funções DuckDB (strftime, date_trunc, etc.).
6. Sugira chart_type baseado no tipo de resultado:
   - bar: SEMPRE que tiver GROUP BY + COUNT/SUM/AVG (comparações entre categorias)
   - line: séries temporais (datas no eixo X)
   - pie: até 8 categorias com proporções/percentuais
   - table: dados tabulares sem agregação (SELECT sem GROUP BY)
   - none: contagem única ou valor escalar (uma única linha/coluna)
   Para "quantos X por Y", "total por Z", o correto é bar ou pie.
7. Se não souber responder, retorne sql vazio e explique no explanation.
8. Colunas STRUCT: o schema já lista os dot-paths completos e prontos para uso.
   Use-os DIRETAMENTE no SQL, sem backticks, sem aspas extras desnecessárias.
   Identificadores com hífen já aparecem entre aspas duplas no schema (ex: "regiao-imediata").
   Exemplo correto:
     SELECT microrregiao.mesorregiao.UF.regiao.nome AS regiao, COUNT(*) AS total
     FROM bronze_ibge_cities
     GROUP BY microrregiao.mesorregiao.UF.regiao.nome
   Exemplo ERRADO (nunca faça):
     SELECT `microrregiao.mesorregiao.UF.regiao.nome` ...  -- backticks são MySQL, não DuckDB
     SELECT 'regiao' AS regiao ...                         -- string literal, não coluna
"""


def _build_schema_context() -> str:
    """Constrói contexto de schema para o agente."""
    tables = list_tables()
    if not tables:
        return "Nenhuma tabela disponível no lakehouse."

    # Agrupar por layer para o LLM entender a hierarquia
    layer_label = {"main": "bronze", "silver": "silver", "gold": "gold"}

    context = "## Tabelas disponíveis\n\n"
    for table in tables:
        name = table["name"]
        db_schema = table.get("schema", "main")
        layer = layer_label.get(db_schema, db_schema)
        schema = get_table_schema_expanded(name, schema=db_schema)
        if not schema:
            continue

        # Para tabelas de silver/gold, usar schema-qualified name no SQL: silver.stg_cities
        sql_ref = name if db_schema == "main" else f"{db_schema}.{name}"
        columns_str = ", ".join(f"{c['name']} ({c['dtype']})" for c in schema)
        context += f"**[{layer}] {sql_ref}**: {columns_str}\n\n"

    return context


def _build_history_context(history: list[dict]) -> str:
    """Constrói bloco de contexto com as últimas trocas da conversa."""
    last_turns = history[-3:]
    lines = ["## Contexto da conversa anterior\n"]
    for turn in last_turns:
        lines.append(f"Pergunta: {turn.get('question', '')}")
        lines.append(f"SQL gerado: {turn.get('sql', '')}")
        lines.append(f"Resultado: {turn.get('explanation', '')}")
        lines.append("")
        lines.append("---")
    return "\n".join(lines)


def ask(
    question: str,
    provider: str | None = None,
    model: str | None = None,
    history: list[dict] | None = None,
) -> dict:
    """
    Recebe pergunta em linguagem natural, retorna SQL + resultado.

    Args:
        question: Pergunta em linguagem natural.
        provider: Provider de LLM ("anthropic", "ollama"). Usa configuração padrão se omitido.
        model: Modelo específico do provider. Usa configuração padrão se omitido.
        history: Lista opcional de trocas anteriores da conversa, no formato
            [{"question": ..., "sql": ..., "explanation": ...}].
            As últimas 3 trocas são injetadas no prompt como contexto.

    Returns:
        Dict com sql, explanation, chart_type, columns, rows, row_count,
        tokens_used, llm_provider, llm_model.
    """
    resolved_provider = provider or getattr(settings, "LLM_PROVIDER", "anthropic")
    llm = get_llm_provider(provider=provider, model=model)

    # O modelo efetivamente usado fica no atributo interno do provider
    resolved_model = model or (
        settings.ANTHROPIC_MODEL if resolved_provider == "anthropic" else settings.OLLAMA_MODEL
    )

    schema_context = _build_schema_context()

    if history:
        history_block = _build_history_context(history)
        user_message = f"""{schema_context}

{history_block}

## Pergunta atual

{question}

Responda APENAS com JSON válido."""
    else:
        user_message = f"""{schema_context}

## Pergunta do usuário

{question}

Responda APENAS com JSON válido."""

    start = time.perf_counter()

    response = llm.generate(
        system_prompt=SYSTEM_PROMPT,
        user_message=user_message,
        max_tokens=1024,
    )

    tokens_used = response.input_tokens + response.output_tokens

    # Parse do JSON
    content = response.content.strip()
    if content.startswith("```"):
        content = content.split("\n", 1)[1].rsplit("```", 1)[0]

    try:
        parsed = json.loads(content)
    except json.JSONDecodeError:
        # Retry: pede ao LLM que corrija o JSON malformado
        retry_message = (
            "Seu JSON anterior estava malformado. Responda APENAS com JSON válido, "
            "sem markdown, sem texto extra:\n\n" + content
        )
        retry_response = llm.generate(
            system_prompt=SYSTEM_PROMPT,
            user_message=retry_message,
            max_tokens=1024,
        )
        tokens_used += retry_response.input_tokens + retry_response.output_tokens
        retry_content = retry_response.content.strip()
        if retry_content.startswith("```"):
            retry_content = retry_content.split("\n", 1)[1].rsplit("```", 1)[0]
        try:
            parsed = json.loads(retry_content)
        except json.JSONDecodeError:
            return {
                "sql": "",
                "explanation": "Não consegui gerar SQL para essa pergunta.",
                "chart_type": "none",
                "columns": [],
                "rows": [],
                "row_count": 0,
                "execution_time_ms": 0,
                "tokens_used": tokens_used,
                "llm_provider": resolved_provider,
                "llm_model": resolved_model,
                "error": "JSON parse error",
            }

    sql = parsed.get("sql", "")
    explanation = parsed.get("explanation", "")
    chart_type = parsed.get("chart_type", "table")

    if not sql:
        return {
            "sql": "",
            "explanation": explanation or "Sem SQL gerado.",
            "chart_type": "none",
            "columns": [],
            "rows": [],
            "row_count": 0,
            "execution_time_ms": 0,
            "tokens_used": tokens_used,
            "llm_provider": resolved_provider,
            "llm_model": resolved_model,
        }

    # Executa SQL no DuckDB
    result = execute_sql(sql)

    total_time_ms = int((time.perf_counter() - start) * 1000)

    return {
        "sql": sql,
        "explanation": explanation,
        "chart_type": chart_type,
        "columns": result.get("columns", []),
        "rows": result.get("rows", []),
        "row_count": result.get("row_count", 0),
        "execution_time_ms": total_time_ms,
        "tokens_used": tokens_used,
        "llm_provider": resolved_provider,
        "llm_model": resolved_model,
        "error": result.get("error", ""),
    }
