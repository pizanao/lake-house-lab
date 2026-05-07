# STATUS.md — LakeHouse Lab

Estado operacional do projeto. Atualizado a cada onda de desenvolvimento.

**Última atualização:** 2026-04-11  
**Fase atual:** Fase 3 — Onda 2 concluída (66 testes passando)

---

## Acesso Local

| Serviço | URL |
|---|---|
| Frontend React | http://localhost:5103 |
| Backend API | http://localhost:8003/api/ |
| Admin Django | http://localhost:8003/admin/ |
| Health Check | http://localhost:8003/api/health/ |

---

## Componentes Ativos

| Componente | Status | Observação |
|---|---|---|
| Ingestão (API/CSV/JSON/URL) | ✅ | 4 fontes demo via `seed_sources` |
| Auto-scheduling Celery Beat | ✅ | Signal `post_save` em DataSource |
| DuckDB multi-schema | ✅ | main, main_silver, main_gold |
| dbt (5 modelos) | ✅ | 18/18 schema tests passando |
| Query Agent (text-to-SQL) | ✅ | Anthropic + Ollama |
| Frontend React | ✅ | 9 componentes + lineage @xyflow |
| Health Check `/api/health/` | ✅ | DuckDB + Redis + dbt_last_run |
| SQL Sanitization | ✅ | DDL/DML bloqueados em execute_sql |
| Rate Limiting `/api/query/` | ✅ | 30 req/min (anon), 60/min (auth) |
| Token Refresh Automático | ✅ | apiFetch intercepta 401, renova via /api/token/refresh/ |
| Histórico de Conversa | ✅ | Query Agent injeta últimas 3 trocas no prompt |
| Retry JSON inválido | ✅ | Segunda chamada ao LLM em JSONDecodeError |
| Export CSV | ✅ | Botão Exportar CSV no QueryDetail |
| UI Query Agent split-pane | ✅ | Histórico 30% / detalhe 70%, sem scroll vertical |
| Testes Backend | ✅ | 66 pytest passando |
| Testes Frontend | ❌ | Vitest não configurado (Onda 4) |
| CI/CD | ❌ | Sem `.github/workflows/` (Onda 4) |
| dbt Test API | ❌ | POST /api/dbt/test/ não implementado (Onda 3) |
| Badges de qualidade | ❌ | CatalogView sem alertas de null% (Onda 3) |

---

## Versões de Dependências

| Dependência | Versão |
|---|---|
| Python | 3.12 |
| Django | 5.1 |
| Django REST Framework | 3.15 |
| dbt-core | 1.9 |
| dbt-duckdb | 1.9 |
| DuckDB | 1.1 |
| PyArrow | 18 |
| Celery | 5.4 |
| React | 18 |
| Vite | 6 |
| @xyflow/react | latest |

---

## dbt Models

| Modelo | Schema | Tipo | Status |
|---|---|---|---|
| stg_cities | main_silver | view | ✅ |
| stg_employees | main_silver | view | ✅ |
| int_cities_enriched | main_silver | table | ✅ |
| cities_by_region | main_gold | table | ✅ |
| employee_analytics | main_gold | table | ✅ |

---

## Roadmap

- ✅ **Fase 1** — Core: ingestão, DuckDB, text-to-SQL, dashboard básico
- ✅ **Fase 2** — Orquestração: multi-schema, Celery Beat, dbt tests, componentização, API tests, health check
- ✅ **Fase 3 Onda 0** — Segurança e fundação: SQL sanitization, rate limiting, AGENTS.md, ADRs, lakehouse.sh
- ✅ **Fase 3 Onda 1** — DX e infra: token refresh automático, docker volume persistente
- ✅ **Fase 3 Onda 2** — Query avançado: histórico de conversa, retry JSON, UI split-pane
- ⏳ **Fase 3 Onda 3** — Data quality: dbt test API, alertas de ingestão, badges de qualidade
- ⏳ **Fase 3 Onda 4** — Testes frontend: Vitest, Testing Library, CI/CD
