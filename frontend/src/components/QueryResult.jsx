import { formatNumber } from "../utils/formatters";
import DataChart from "./DataChart";

function exportCsv(columns, rows, question) {
  const header = columns.join(",");
  const lines = rows.map(row =>
    (Array.isArray(row) ? row : columns.map(c => row[c]))
      .map(v => (v === null || v === undefined ? "" : `"${String(v).replace(/"/g, '""')}"`))
      .join(",")
  );
  const csv = [header, ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `query-${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Compact variant: shown in left-pane history list ─────────────────────────
export function QueryHistoryItem({ query, active, onClick }) {
  const hasChart = query.chart_type && query.chart_type !== "table" && query.chart_type !== "none";
  return (
    <div
      onClick={onClick}
      className={active ? "" : ""}
      style={{
        padding: "10px 14px",
        cursor: "pointer",
        borderLeft: active ? "3px solid var(--accent)" : "3px solid transparent",
        borderBottom: "1px solid var(--border)",
        background: active ? "var(--accent-dim)" : "transparent",
        transition: "background 0.15s",
      }}
      onMouseEnter={e => { if (!active) e.currentTarget.style.background = "var(--surface2)"; }}
      onMouseLeave={e => { if (!active) e.currentTarget.style.background = "transparent"; }}
    >
      <div style={{ fontSize: 12, fontWeight: active ? 600 : 400, color: "var(--fg)", lineHeight: 1.4, marginBottom: 5 }}>
        {query.user_question}
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {query.row_count != null && (
          <span style={{
            fontSize: 9, padding: "2px 6px", borderRadius: 3,
            background: "var(--surface2)", color: "var(--muted)",
            fontFamily: "var(--mono)", border: "1px solid var(--border)",
          }}>
            {formatNumber(query.row_count)} rows
          </span>
        )}
        {query.execution_time_ms != null && (
          <span style={{
            fontSize: 9, padding: "2px 6px", borderRadius: 3,
            background: "var(--surface2)", color: "var(--muted)",
            fontFamily: "var(--mono)", border: "1px solid var(--border)",
          }}>
            {query.execution_time_ms}ms
          </span>
        )}
        {hasChart && (
          <span style={{
            fontSize: 9, padding: "2px 6px", borderRadius: 3,
            background: "var(--accent-dim)", color: "var(--accent)",
            fontFamily: "var(--mono)", border: "1px solid #10b98130",
            textTransform: "uppercase", letterSpacing: 0.5,
          }}>
            {query.chart_type}
          </span>
        )}
        {query.error_message && (
          <span style={{
            fontSize: 9, padding: "2px 6px", borderRadius: 3,
            background: "#ef444420", color: "#ef4444",
            fontFamily: "var(--mono)", border: "1px solid #ef444430",
          }}>
            erro
          </span>
        )}
      </div>
    </div>
  );
}

// ── Full detail variant: shown in right-pane ──────────────────────────────────
export function QueryDetail({ query }) {
  const hasResults = query.result_preview?.length > 0;
  const hasChart = query.chart_type && query.chart_type !== "table" && query.chart_type !== "none";

  return (
    <div className="fade-up" style={{ padding: "16px 20px" }}>
      {/* Question */}
      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12, color: "var(--fg)", lineHeight: 1.4 }}>
        {query.user_question}
      </div>

      {/* SQL block */}
      {query.generated_sql && (
        <div style={{
          padding: "10px 14px", background: "var(--surface2)", borderRadius: 8,
          fontFamily: "var(--mono)", fontSize: 12, color: "var(--accent)",
          whiteSpace: "pre-wrap", marginBottom: 12,
          border: "1px solid var(--border)", lineHeight: 1.6,
        }}>
          {query.generated_sql}
        </div>
      )}

      {/* Error */}
      {query.error_message && (
        <div style={{ marginBottom: 12, fontSize: 12, color: "#ef4444", fontFamily: "var(--mono)" }}>
          Erro: {query.error_message}
        </div>
      )}

      {/* Meta row */}
      <div style={{ display: "flex", gap: 12, marginBottom: 12, fontSize: 11, color: "var(--muted)", alignItems: "center", flexWrap: "wrap" }}>
        <span>{formatNumber(query.row_count)} rows</span>
        <span>{query.execution_time_ms}ms</span>
        <span>{query.tokens_used} tokens</span>
        <span style={{ textTransform: "uppercase", letterSpacing: 1 }}>{query.chart_type}</span>
        {query.llm_provider && (
          <span style={{ fontFamily: "var(--mono)", color: "var(--accent)", opacity: 0.7 }}>
            {query.llm_provider}{query.llm_model ? ` · ${query.llm_model}` : ""}
          </span>
        )}
        {hasResults && (
          <button
            onClick={() => exportCsv(query.result_columns, query.result_preview, query.user_question)}
            title="Exportar CSV"
            style={{
              padding: "3px 10px", background: "transparent",
              border: "1px solid var(--border)", borderRadius: 4,
              color: "var(--muted)", cursor: "pointer", fontSize: 10,
              fontFamily: "var(--font)", marginLeft: "auto",
            }}
          >
            ↓ CSV
          </button>
        )}
      </div>

      {/* Chart */}
      {hasChart && hasResults && (
        <div style={{ marginBottom: 12 }}>
          <DataChart query={query} />
        </div>
      )}

      {/* Table */}
      {hasResults && (
        <div style={{ overflowX: "auto", borderRadius: 8, border: "1px solid var(--border)" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, fontFamily: "var(--mono)" }}>
            <thead>
              <tr style={{ background: "var(--surface2)" }}>
                {query.result_columns.map((c, i) => (
                  <th key={i} style={{
                    padding: "8px 14px", textAlign: "left", borderBottom: "1px solid var(--border)",
                    color: "var(--muted)", fontWeight: 500, fontSize: 11,
                  }}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {query.result_preview.slice(0, 10).map((row, i) => (
                <tr key={i} style={{ borderBottom: "1px solid var(--border)" }}>
                  {(Array.isArray(row) ? row : query.result_columns.map(c => row[c])).map((cell, j) => (
                    <td key={j} style={{
                      padding: "8px 14px",
                      color: typeof cell === "number" ? "var(--accent)" : "var(--fg)",
                    }}>
                      {typeof cell === "number" ? formatNumber(cell) : String(cell ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Default export: legacy full-card variant (used outside split-pane) ────────
export default function QueryResult({ query }) {
  const hasResults = query.result_preview?.length > 0;

  return (
    <div className="fade-up" style={{
      background: "var(--surface)", borderRadius: 10, border: "1px solid var(--border)",
      marginBottom: 12, overflow: "hidden",
    }}>
      <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--border)" }}>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 6 }}>{query.user_question}</div>
        {query.generated_sql && (
          <div style={{
            padding: "8px 12px", background: "var(--surface2)", borderRadius: 6,
            fontFamily: "var(--mono)", fontSize: 12, color: "var(--accent)", whiteSpace: "pre-wrap",
          }}>
            {query.generated_sql}
          </div>
        )}
        {query.error_message && (
          <div style={{ marginTop: 6, fontSize: 12, color: "#ef4444", fontFamily: "var(--mono)" }}>
            Erro: {query.error_message}
          </div>
        )}
        <div style={{ display: "flex", gap: 14, marginTop: 8, fontSize: 11, color: "var(--muted)", alignItems: "center", flexWrap: "wrap" }}>
          <span>{formatNumber(query.row_count)} rows</span>
          <span>{query.execution_time_ms}ms</span>
          <span>{query.tokens_used} tokens</span>
          <span style={{ textTransform: "uppercase", letterSpacing: 1 }}>{query.chart_type}</span>
          {query.llm_provider && (
            <span style={{ fontFamily: "var(--mono)", color: "var(--accent)", opacity: 0.7 }}>
              {query.llm_provider}{query.llm_model ? ` · ${query.llm_model}` : ""}
            </span>
          )}
          {hasResults && (
            <button
              onClick={() => exportCsv(query.result_columns, query.result_preview, query.user_question)}
              title="Exportar CSV"
              style={{
                padding: "3px 10px", background: "transparent",
                border: "1px solid var(--border)", borderRadius: 4,
                color: "var(--muted)", cursor: "pointer", fontSize: 10,
                fontFamily: "var(--font)", marginLeft: "auto",
              }}
            >
              ↓ CSV
            </button>
          )}
        </div>
      </div>

      {query.chart_type && query.chart_type !== "table" && hasResults && (
        <div style={{ padding: "12px 16px" }}>
          <DataChart query={query} />
        </div>
      )}

      {hasResults && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, fontFamily: "var(--mono)" }}>
            <thead>
              <tr>
                {query.result_columns.map((c, i) => (
                  <th key={i} style={{
                    padding: "8px 14px", textAlign: "left", borderBottom: "1px solid var(--border)",
                    color: "var(--muted)", fontWeight: 500, fontSize: 11,
                  }}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {query.result_preview.slice(0, 10).map((row, i) => (
                <tr key={i} style={{ borderBottom: "1px solid var(--border)" }}>
                  {(Array.isArray(row) ? row : query.result_columns.map(c => row[c])).map((cell, j) => (
                    <td key={j} style={{
                      padding: "8px 14px",
                      color: typeof cell === "number" ? "var(--accent)" : "var(--fg)",
                    }}>
                      {typeof cell === "number" ? formatNumber(cell) : String(cell ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
