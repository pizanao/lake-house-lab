# ADR-002: DuckDB como Engine Analítica

**Data:** 2026-01-15  
**Status:** Aceita  
**Autores:** Daniel Pizani

---

## Contexto

Com os dados em Parquet, o projeto precisa de uma engine analítica para:
1. Executar queries SQL sobre os dados (text-to-SQL agent)
2. Expor o catálogo de tabelas e schemas
3. Integrar com dbt para transformações

O ambiente é local/lab (Docker Compose), sem cluster, com volume de dados na ordem de milhões de linhas.

---

## Decisão

**DuckDB em modo in-process (embedded) como única engine analítica.**

- Um único arquivo `data/lakehouse.duckdb` compartilhado por leitura entre todos os processos
- dbt-duckdb materializa modelos nos schemas `main_silver` e `main_gold` dentro do arquivo
- Views Parquet registradas automaticamente a cada conexão pelo `duckdb_connector.py`
- Arquivo DuckDB montado como volume Docker persistente

---

## Consequências

**Positivas:**
- Zero latência de rede — DuckDB roda no mesmo processo do Django
- Lê Parquet nativo com performance columnar completa
- Suporte nativo a tipos STRUCT (necessário para dados IBGE aninhados)
- dbt-duckdb integra sem servidor separado
- API simples: `duckdb.connect(path)` — sem configuração de cluster
- Queries analíticas complexas (window functions, lateral joins, QUALIFY) funcionam nativamente

**Negativas:**
- Escrita concorrente não suportada — apenas um writer por vez (aceitável: dbt roda isolado, reads são concorrentes)
- Sem pool de conexões nativo — cada `execute_sql` abre/fecha conexão (otimização pendente: Onda 1)
- Views registradas por processo — workers Celery separados registram views independentemente
- Sem suporte a subscriptions ou triggers (não necessário para o caso de uso)

---

## Detalhe Crítico: STRUCT Aninhado

Os dados do IBGE municípios têm colunas STRUCT profundamente aninhadas:
```
microrregiao STRUCT(mesorregiao STRUCT(UF STRUCT(id, nome, sigla, regiao STRUCT(id, nome, sigla))))
```

DuckDB acessa via dot-notation: `microrregiao.mesorregiao.UF.regiao.nome`  
Colunas com hífens exigem aspas: `"regiao-imediata"."regiao-intermediaria".UF.regiao.nome`

O `duckdb_connector.py` expõe `get_table_schema_expanded()` que faz o flatten automaticamente para o schema context do text-to-SQL agent.

---

## Alternativas Consideradas

| Alternativa | Motivo de Rejeição |
|---|---|
| Apache Spark | Requer cluster JVM; overhead impossível para ambiente lab local |
| Trino/Presto | Requer coordenador + workers separados; complexidade operacional excessiva |
| SQLite | Sem suporte a Parquet nativo; sem columnar storage; sem tipos STRUCT |
| PostgreSQL com extensão Parquet | Sem extensão madura e estável para leitura Parquet nativa |
| Polars (Python) | Excelente para ETL, mas sem integração com dbt e sem SQL como interface primária |
