# ADR-001: Parquet como Camada de Armazenamento de Dados

**Data:** 2026-01-15  
**Status:** Aceita  
**Autores:** Daniel Pizani

---

## Contexto

O LakeHouse Lab precisa armazenar dados brutos ingeridos de APIs, CSVs e JSONs, além dos dados transformados pelo dbt. A questão central é: onde vive o dado analítico — no PostgreSQL (já presente para metadata) ou em arquivos?

O projeto tem escopo educacional/lab: demonstrar um pipeline de data lakehouse completo com camadas bronze/silver/gold. O banco PostgreSQL já está em uso para metadata (DataSource, IngestionLog, QuerySession, DbtRun).

---

## Decisão

**Dados analíticos vivem em arquivos Parquet nas camadas bronze/silver/gold. PostgreSQL é usado exclusivamente para metadata.**

Estrutura de diretórios:
```
data/
├── bronze/{source-name}/{date}.parquet   ← dados brutos, imutáveis
├── silver/                               ← dbt materializations (views no DuckDB)
└── gold/                                 ← dbt materializations (tables no DuckDB)
```

---

## Consequências

**Positivas:**
- Parquet é columnar e comprimido — leituras analíticas muito mais eficientes que PostgreSQL row-store
- DuckDB lê Parquet nativamente via `read_parquet()` sem staging intermediário
- Dados brutos são imutáveis (append-only por data) — auditoria e reprocessamento triviais
- Sem lock-in de database — qualquer engine que leia Parquet (Spark, Polars, Pandas) funciona
- dbt-duckdb materializa modelos diretamente no arquivo `lakehouse.duckdb` (schemas `main_silver`, `main_gold`)

**Negativas:**
- Dados não são consultáveis via SQL padrão sem passar pelo DuckDB
- Sem transações ACID nos dados analíticos
- Monitoramento de tamanho de disco necessário para produção
- Workers Celery separados não compartilham estado de views DuckDB (cada um registra suas próprias views)

---

## Alternativas Consideradas

| Alternativa | Motivo de Rejeição |
|---|---|
| PostgreSQL com JSONB para dados brutos | Sem suporte a operações analíticas eficientes; overhead de escrita em ingestão em lote |
| PostgreSQL com tabelas tipadas | Schema rígido incompatível com fontes heterogêneas (IBGE STRUCT, CSV variável) |
| Armazenamento em memória (Redis) | Não persistente; inadequado para dados históricos |
| SQLite por fonte | Sem suporte a consultas cross-source; sem ecossistema dbt |
