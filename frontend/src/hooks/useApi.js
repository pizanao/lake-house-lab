import { useCallback, useEffect, useState } from "react";

const BASE = "/api";

/** Lê token JWT do localStorage. */
function getToken() {
  return localStorage.getItem("access_token") || "";
}

/** Headers padrão com JWT quando disponível. */
function authHeaders(extra = {}) {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

/**
 * Decodifica o payload de um JWT sem biblioteca externa.
 * Retorna null se o token for inválido ou não existir.
 */
function decodeJwtPayload(token) {
  if (!token) return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    // base64url → base64 padrão
    let base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    // padding necessário para atob
    while (base64.length % 4 !== 0) base64 += "=";
    return JSON.parse(atob(base64));
  } catch {
    return null;
  }
}

/**
 * Renova o access token usando o refresh token armazenado.
 * Com ROTATE_REFRESH_TOKENS=True o backend retorna um novo refresh também.
 * Lança erro (e chama logout) se o refresh falhar.
 */
async function refreshAccessToken() {
  const refreshToken = localStorage.getItem("refresh_token");
  if (!refreshToken) {
    logout();
    throw new Error("Sem refresh token — sessão encerrada.");
  }
  const r = await fetch(`${BASE}/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh: refreshToken }),
  });
  if (!r.ok) {
    logout();
    throw new Error("Refresh token expirado — faça login novamente.");
  }
  const data = await r.json();
  localStorage.setItem("access_token", data.access);
  // SimpleJWT com ROTATE_REFRESH_TOKENS=True devolve novo refresh
  if (data.refresh) {
    localStorage.setItem("refresh_token", data.refresh);
  }
  return data.access;
}

/**
 * Wrapper sobre fetch que trata 401 tentando renovar o token UMA vez.
 * Substitui fetch direto em todas as funções que usam authHeaders().
 */
async function apiFetch(url, options = {}) {
  let r = await fetch(url, options);

  if (r.status === 401) {
    // Tenta renovar o access token e repetir a requisição
    let newToken;
    try {
      newToken = await refreshAccessToken();
    } catch (err) {
      // refreshAccessToken já chamou logout()
      throw err;
    }

    // Atualiza o header Authorization com o novo token
    const updatedOptions = {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${newToken}`,
      },
    };
    r = await fetch(url, updatedOptions);

    // Se ainda falhar após o refresh, encerra a sessão
    if (r.status === 401) {
      logout();
      throw new Error("Sessão expirada — faça login novamente.");
    }
  }

  return r;
}

/** Hook genérico para GET com estado loading/error. */
export function useApi(endpoint, options = {}) {
  const { autoFetch = true } = options;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await apiFetch(`${BASE}${endpoint}`, { headers: authHeaders() });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setData(await r.json());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    if (autoFetch) fetchData();
  }, [autoFetch, fetchData]);

  return { data, loading, error, refetch: fetchData };
}

/** POST /api/query/ — pergunta → QuerySession */
export async function postQuery(question, { provider = null, model = null } = {}) {
  const body = { question };
  if (provider) body.provider = provider;
  if (model) body.model = model;
  const r = await apiFetch(`${BASE}/query/`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** POST /api/sources/{id}/ingest/ — dispara ingestão */
export async function ingestSource(id) {
  const r = await apiFetch(`${BASE}/sources/${id}/ingest/`, {
    method: "POST",
    headers: authHeaders(),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** GET /api/sources/ — lista DataSources */
export async function fetchSources() {
  const r = await apiFetch(`${BASE}/sources/`, { headers: authHeaders() });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** GET /api/catalog/discover/ — descobre tabelas DuckDB */
export async function fetchCatalogTables() {
  const r = await apiFetch(`${BASE}/catalog/discover/`, { headers: authHeaders() });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** GET /api/catalog/schema/ — schema completo para autocomplete: {table: [cols]} */
export async function fetchCatalogSchema() {
  const r = await apiFetch(`${BASE}/catalog/schema/`, { headers: authHeaders() });
  if (!r.ok) return {};
  return r.json();
}

/** GET /api/dbt/lineage/ — grafo de lineage do manifest.json */
export async function fetchDbtLineage() {
  const r = await apiFetch(`${BASE}/dbt/lineage/`, { headers: authHeaders() });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** POST /api/sources/upload/ — upload de CSV ou JSON */
export async function postUpload(file, name, displayName = "") {
  const form = new FormData();
  form.append("file", file);
  form.append("name", name);
  if (displayName) form.append("display_name", displayName);
  const token = localStorage.getItem("access_token") || "";
  const r = await apiFetch(`${BASE}/sources/upload/`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** GET /api/catalog/{table}/profile/ — perfil de uma tabela */
export async function fetchTableProfile(tableName) {
  const r = await apiFetch(`${BASE}/catalog/${tableName}/profile/`, { headers: authHeaders() });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** GET /api/query/history/ — histórico de queries */
export async function fetchQueryHistory() {
  const r = await apiFetch(`${BASE}/query/history/`, { headers: authHeaders() });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** POST /api/dbt/run/ — dispara dbt */
export async function runDbt(command = "run", select = "") {
  const r = await apiFetch(`${BASE}/dbt/run/`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ command, select }),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** POST /api/token/ — login com user/password, salva token */
export async function login(username, password) {
  const r = await fetch(`${BASE}/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!r.ok) throw new Error("Credenciais inválidas");
  const data = await r.json();
  localStorage.setItem("access_token", data.access);
  localStorage.setItem("refresh_token", data.refresh);
  return data;
}

export function logout() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
}

/**
 * Verifica se há uma sessão ativa com token JWT válido (não expirado).
 * Decodifica o payload do JWT sem biblioteca externa para checar o campo `exp`.
 */
export function isLoggedIn() {
  const token = localStorage.getItem("access_token");
  if (!token) return false;
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return false;
  return payload.exp > Math.floor(Date.now() / 1000);
}
