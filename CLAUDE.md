# CLAUDE.md — LakeHouse Lab

## Identidade do Projeto

Data Lakehouse local com camadas bronze/silver/gold em Parquet, transformações dbt Core, DuckDB como engine analítica e agente text-to-SQL com Claude API.

## Stack

- Python 3.12 + Django 5.1 + DRF 3.15
- Celery 5.4 + Redis 7
- PostgreSQL 16 (metadata only — dados vivem em Parquet/DuckDB)
- dbt Core 1.9 + dbt-duckdb
- DuckDB 1.1 + PyArrow 18
- React 18 + Recharts + Vite 6
- Claude API (text-to-SQL)

## Arquitetura de Dados

```
APIs/CSV/JSON → Ingestores → Bronze (Parquet raw)
                                ↓
                            dbt Core
                                ↓
                    Silver (Parquet limpo) → Gold (Parquet agregado)
                                ↓
                            DuckDB (lê Parquet direto)
                                ↓
                        Agente Text-to-SQL (Claude API)
                                ↓
                        Dashboard React (query bar + chart + table)
```

## Estrutura

```
lakehouse-lab/
├── backend/lakehouse/
│   ├── models.py           # DataSource, IngestionLog, CatalogEntry, QuerySession, DbtRun
│   ├── ingestion/engine.py # Conectores: API, CSV, JSON, URL → Parquet bronze
│   ├── catalog/duckdb_connector.py  # DuckDB: execute_sql, list_tables, profile_table
│   ├── query_agent/engine.py        # Text-to-SQL com Claude API (schema-aware)
│   ├── dbt_runner/engine.py         # Executa dbt via subprocess
│   ├── tasks.py            # Celery: run_ingestion_task, run_dbt_task
│   └── api/                # Views + Serializers + URLs
├── dbt_project/
│   ├── models/staging/     # stg_cities, stg_employees
│   ├── models/intermediate/ # int_cities_enriched
│   ├── models/marts/       # cities_by_region, employee_analytics
│   └── profiles.yml        # DuckDB connection
├── data/
│   ├── bronze/             # Parquet raw
│   ├── silver/             # Parquet limpo (dbt)
│   └── gold/               # Parquet agregado (dbt)
└── frontend/src/App.jsx    # Dashboard: Query Agent + Catálogo + Fontes
```

## Modelos (metadata no PostgreSQL)

- **DataSource** — name, display_name, source_type(api/csv/json/url), config(JSON), schedule_cron
- **IngestionLog** — source(FK), status, layer, rows_loaded, file_path, file_size
- **CatalogEntry** — table_name, layer(bronze/silver/gold), columns(JSON), row_count, profile(JSON)
- **QuerySession** — user_question, generated_sql, result_preview, result_columns, chart_type, tokens_used
- **DbtRun** — command, status, models_run, output_log

## Endpoints

- GET/POST /api/sources/ — CRUD fontes
- POST /api/sources/{id}/ingest/ — disparar ingestão
- POST /api/sources/upload/ — upload CSV/JSON
- GET /api/catalog/ — listar tabelas
- GET /api/catalog/{table}/profile/ — profiling
- GET /api/catalog/discover/ — descobrir tabelas no DuckDB
- POST /api/query/ — text-to-SQL (pergunta → SQL → resultado)
- GET /api/query/history/ — histórico
- POST /api/dbt/run/ — executar dbt
- GET /api/dbt/models/ — listar execuções

## Fontes Demo

1. IBGE Estados (API) — 27 estados
2. IBGE Municípios (API) — 5.570 cidades
3. BCB Selic (API) — série histórica
4. Sample Employees (CSV) — 15 funcionários

## dbt Models

- staging/stg_cities — limpa municípios IBGE
- staging/stg_employees — limpa funcionários
- intermediate/int_cities_enriched — contagem por estado
- marts/cities_by_region — gold: resumo por região
- marts/employee_analytics — gold: métricas RH por departamento

## Convenções

- Mesmas do DataFlow Agent (type hints, docstrings PT-BR)
- Frontend: Outfit + JetBrains Mono, accent amber, dark theme
- Dados em Parquet (não no PostgreSQL) — PG é só metadata
- DuckDB registra views automaticamente para cada Parquet encontrado
