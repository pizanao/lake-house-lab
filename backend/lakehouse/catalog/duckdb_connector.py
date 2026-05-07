"""
LakeHouse Lab — DuckDB Connector

Engine analítica que lê Parquet direto das camadas bronze/silver/gold.
Fornece: execução de SQL, discovery de tabelas, profiling.
"""
import logging
from pathlib import Path

import duckdb
from django.conf import settings

logger = logging.getLogger(__name__)


def get_connection() -> duckdb.DuckDBPyConnection:
    """Cria conexão DuckDB com views para as camadas do lakehouse."""
    conn = duckdb.connect(settings.DUCKDB_PATH)
    _register_parquet_views(conn)
    return conn


def _register_parquet_views(conn: duckdb.DuckDBPyConnection):
    """Registra views para cada Parquet encontrado nas camadas."""
    for layer in ["bronze", "silver", "gold"]:
        layer_dir = getattr(settings, f"{layer.upper()}_DIR")
        if not layer_dir.exists():
            continue

        for parquet_file in Path(layer_dir).rglob("*.parquet"):
            # Gera nome da view: layer_sourcename (ex: bronze_ibge_cities)
            relative = parquet_file.relative_to(layer_dir)
            parts = list(relative.parts)
            stem = parts[-1].replace(".parquet", "").replace("-", "_")

            if len(parts) > 1:
                view_name = f"{layer}_{parts[0].replace('-', '_')}"
            else:
                view_name = f"{layer}_{stem}"

            try:
                conn.execute(
                    f"CREATE OR REPLACE VIEW {view_name} AS "
                    f"SELECT * FROM read_parquet('{parquet_file}')"
                )
            except Exception as e:
                logger.warning(f"Falha ao registrar view {view_name}: {e}")


_BLOCKED_STATEMENTS = (
    "drop", "create", "alter", "truncate", "insert", "update", "delete",
    "replace", "rename", "attach", "detach", "import", "export", "copy",
    "pragma", "vacuum", "analyze", "grant", "revoke",
)


def _validate_sql(sql: str) -> None:
    """
    Valida SQL gerado pelo LLM — bloqueia DDL, DML e múltiplos statements.

    Raises:
        ValueError: se o SQL contém instruções não permitidas.
    """
    normalized = sql.strip().lower()

    # Bloqueia múltiplos statements (ponto-e-vírgula no meio da query)
    stripped = normalized.rstrip(";")
    if ";" in stripped:
        raise ValueError("SQL com múltiplos statements não é permitido.")

    # Bloqueia DDL/DML pela primeira palavra do statement
    first_word = stripped.split()[0] if stripped.split() else ""
    if first_word in _BLOCKED_STATEMENTS:
        raise ValueError(f"Instrução SQL não permitida: {first_word.upper()}")


def execute_sql(sql: str, limit: int = 100) -> dict:
    """
    Executa SQL no DuckDB e retorna resultado.

    Returns:
        Dict com columns, rows, row_count, execution_time_ms.
    """
    import time

    try:
        _validate_sql(sql)
    except ValueError as e:
        return {
            "columns": [], "rows": [], "row_count": 0,
            "execution_time_ms": 0, "error": str(e),
        }

    conn = get_connection()

    start = time.perf_counter()
    try:
        result = conn.execute(sql)
        columns = [desc[0] for desc in result.description]
        rows = result.fetchmany(limit)
        total_count = len(rows)

        # Tenta contar total se tem mais que o limit
        if total_count == limit:
            try:
                count_result = conn.execute(f"SELECT COUNT(*) FROM ({sql}) t")
                total_count = count_result.fetchone()[0]
            except Exception:
                pass

        execution_time_ms = int((time.perf_counter() - start) * 1000)

        # Converte para tipos serializáveis
        serializable_rows = []
        for row in rows:
            serializable_rows.append([
                str(v) if not isinstance(v, (int, float, str, bool, type(None))) else v
                for v in row
            ])

        return {
            "columns": columns,
            "rows": serializable_rows,
            "row_count": total_count,
            "execution_time_ms": execution_time_ms,
        }
    except Exception as e:
        execution_time_ms = int((time.perf_counter() - start) * 1000)
        return {
            "columns": [],
            "rows": [],
            "row_count": 0,
            "execution_time_ms": execution_time_ms,
            "error": str(e),
        }
    finally:
        conn.close()


LAKEHOUSE_SCHEMAS = ("main", "main_silver", "main_gold")


def list_tables() -> list[dict]:
    """Lista todas as views/tabelas registradas no DuckDB (schemas main, silver, gold)."""
    conn = get_connection()
    try:
        placeholders = ", ".join(f"'{s}'" for s in LAKEHOUSE_SCHEMAS)
        result = conn.execute(
            f"SELECT table_schema, table_name, table_type FROM information_schema.tables "
            f"WHERE table_schema IN ({placeholders}) ORDER BY table_schema, table_name"
        )
        return [
            {"schema": row[0], "name": row[1], "type": row[2]}
            for row in result.fetchall()
        ]
    finally:
        conn.close()


def get_table_schema(table_name: str, schema: str | None = None) -> list[dict]:
    """Retorna schema de uma tabela/view. Se schema omitido, busca em todos os schemas lakehouse."""
    conn = get_connection()
    try:
        if schema:
            where = f"table_name = '{table_name}' AND table_schema = '{schema}'"
        else:
            placeholders = ", ".join(f"'{s}'" for s in LAKEHOUSE_SCHEMAS)
            where = f"table_name = '{table_name}' AND table_schema IN ({placeholders})"
        result = conn.execute(
            f"SELECT column_name, data_type, is_nullable "
            f"FROM information_schema.columns "
            f"WHERE {where} ORDER BY ordinal_position"
        )
        return [
            {"name": row[0], "dtype": row[1], "nullable": row[2] == "YES"}
            for row in result.fetchall()
        ]
    finally:
        conn.close()


def _quote_ident(name: str) -> str:
    """Adiciona aspas em identificadores com caracteres especiais."""
    if not name.startswith('"') and ("-" in name or " " in name or (name and name[0].isdigit())):
        return f'"{name}"'
    return name


def _parse_struct_inner(inner: str) -> list[tuple[str, str]]:
    """
    Faz parse do conteúdo interno de um STRUCT: 'campo1 TIPO1, campo2 STRUCT(...), ...'
    Retorna lista de (nome_campo, tipo_campo).
    """
    fields = []
    depth = 0
    current = ""
    for char in inner:
        if char == "(":
            depth += 1
            current += char
        elif char == ")":
            depth -= 1
            current += char
        elif char == "," and depth == 0:
            fields.append(current.strip())
            current = ""
        else:
            current += char
    if current.strip():
        fields.append(current.strip())

    result = []
    for field in fields:
        # O nome do campo pode estar entre aspas: "regiao-intermediaria" STRUCT(...)
        if field.startswith('"'):
            end_quote = field.index('"', 1)
            name = field[: end_quote + 1]  # mantém aspas
            dtype = field[end_quote + 1 :].strip()
        else:
            parts = field.split(" ", 1)
            name = parts[0] if parts else ""
            dtype = parts[1] if len(parts) > 1 else ""
        if name:
            result.append((name, dtype))
    return result


def _flatten_struct(prefix: str, col_name: str, col_type: str) -> list[tuple[str, str]]:
    """
    Expande colunas STRUCT em caminhos pontuados (dot-path) do DuckDB.
    Ex: microrregiao STRUCT(...) → microrregiao.mesorregiao.UF.regiao.nome VARCHAR
    """
    quoted = _quote_ident(col_name)
    path = f"{prefix}.{quoted}" if prefix else quoted
    if col_type.upper().startswith("STRUCT("):
        inner = col_type[7:-1]
        subfields = _parse_struct_inner(inner)
        result = []
        for sub_name, sub_type in subfields:
            result.extend(_flatten_struct(path, sub_name, sub_type))
        return result
    return [(path, col_type)]


def get_table_schema_expanded(table_name: str, schema: str | None = None) -> list[dict]:
    """
    Retorna schema expandido: colunas STRUCT são achatadas em dot-paths DuckDB.
    Exemplo de saída para bronze_ibge_cities:
      {"name": "microrregiao.mesorregiao.UF.regiao.nome", "dtype": "VARCHAR"}
    """
    columns = get_table_schema(table_name, schema=schema)
    expanded = []
    for col in columns:
        paths = _flatten_struct("", col["name"], col["dtype"])
        for path, dtype in paths:
            expanded.append({"name": path, "dtype": dtype})
    return expanded


def get_all_schemas() -> dict:
    """Retorna schema de todas as tabelas/views: {table_name: [col_name, ...]} (todos os schemas lakehouse)."""
    conn = get_connection()
    try:
        placeholders = ", ".join(f"'{s}'" for s in LAKEHOUSE_SCHEMAS)
        tables = conn.execute(
            f"SELECT table_schema, table_name FROM information_schema.tables "
            f"WHERE table_schema IN ({placeholders}) ORDER BY table_schema, table_name"
        ).fetchall()
        result = {}
        for table_schema, table_name in tables:
            cols = conn.execute(
                "SELECT column_name FROM information_schema.columns "
                f"WHERE table_name = '{table_name}' AND table_schema = '{table_schema}' "
                "ORDER BY ordinal_position"
            ).fetchall()
            # Prefixar com schema para evitar colisão de nomes
            key = table_name if table_schema == "main" else f"{table_schema}.{table_name}"
            result[key] = [c[0] for c in cols]
        return result
    finally:
        conn.close()


def profile_table(table_name: str) -> dict:
    """Profiling básico de uma tabela: count, nulls, unique, min/max.
    Aceita nomes simples (bronze_ibge_cities) ou qualificados (silver.stg_cities).
    """
    conn = get_connection()
    try:
        # Suporta schema-qualified: "silver.stg_cities" → schema="silver", name="stg_cities"
        if "." in table_name and not table_name.startswith('"'):
            db_schema, bare_name = table_name.split(".", 1)
        else:
            db_schema, bare_name = None, table_name

        sql_ref = table_name  # usado nas queries SQL
        # Row count
        count = conn.execute(f"SELECT COUNT(*) FROM {sql_ref}").fetchone()[0]

        # Schema
        schema = get_table_schema(bare_name, schema=db_schema)

        # Profile por coluna
        column_profiles = []
        for col in schema:
            col_name = col["name"]
            try:
                stats = conn.execute(f"""
                    SELECT 
                        COUNT(*) as total,
                        COUNT({col_name}) as non_null,
                        COUNT(DISTINCT {col_name}) as distinct_count,
                        MIN({col_name}::VARCHAR) as min_val,
                        MAX({col_name}::VARCHAR) as max_val
                    FROM {table_name}
                """).fetchone()

                column_profiles.append({
                    "name": col_name,
                    "dtype": col["dtype"],
                    "null_count": stats[0] - stats[1],
                    "null_pct": round((stats[0] - stats[1]) / stats[0] * 100, 2) if stats[0] else 0,
                    "distinct_count": stats[2],
                    "min": stats[3],
                    "max": stats[4],
                })
            except Exception:
                column_profiles.append({"name": col_name, "dtype": col["dtype"], "error": "profile failed"})

        return {
            "table_name": table_name,
            "row_count": count,
            "column_count": len(schema),
            "columns": column_profiles,
        }
    finally:
        conn.close()
