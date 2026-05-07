import { useState, useEffect, useCallback } from "react";
import { fetchSources, ingestSource } from "../hooks/useApi";
import { formatDate, formatNumber } from "../utils/formatters";
import { Spinner } from "./atoms";

export default function SourcesView() {
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [ingesting, setIngesting] = useState({});

  const load = useCallback(() => {
    setLoading(true);
    fetchSources()
      .then(data => setSources(Array.isArray(data) ? data : data.results || []))
      .catch(() => setSources([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleIngest = async (id, name) => {
    setIngesting(prev => ({ ...prev, [id]: true }));
    try {
      await ingestSource(id);
    } catch (e) {
      alert(`Erro ao ingerir ${name}: ${e.message}`);
    } finally {
      setIngesting(prev => ({ ...prev, [id]: false }));
      setTimeout(load, 1500);
    }
  };

  if (loading) return <div style={{ color: "var(--muted)", fontSize: 13 }}>Carregando fontes...</div>;
  if (!sources.length) return (
    <div style={{ color: "var(--muted)", fontSize: 13 }}>
      Nenhuma fonte cadastrada. Execute <code style={{ fontFamily: "var(--mono)", color: "var(--accent)" }}>python manage.py seed_sources</code> para criar as fontes demo.
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {sources.map((s, i) => {
        const last = s.last_ingestion;
        const isIngesting = ingesting[s.id];
        return (
          <div key={s.id} className="fade-up" style={{
            animationDelay: `${i * 60}ms`,
            padding: "16px 18px", background: "var(--surface)", borderRadius: 10,
            border: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{s.display_name}</div>
              <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 4 }}>
                Tipo: {s.source_type}
                {last && ` · Última: ${formatDate(last.created_at)} · ${formatNumber(last.rows_loaded)} rows`}
                {last?.status === "failed" && <span style={{ color: "#ef4444" }}> · FALHOU</span>}
                {s.schedule_cron && (
                  <span style={{ marginLeft: 8, color: "var(--accent)", fontFamily: "var(--mono)" }}>
                    ⏰ {s.schedule_cron}
                  </span>
                )}
              </div>
            </div>
            <button
              onClick={() => handleIngest(s.id, s.display_name)}
              disabled={isIngesting}
              style={{
                padding: "6px 14px", background: "var(--accent-dim)",
                border: "1px solid #10b98130", color: "var(--accent)", borderRadius: 6,
                cursor: isIngesting ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 600,
                fontFamily: "var(--font)", opacity: isIngesting ? 0.6 : 1,
                display: "flex", alignItems: "center", gap: 6,
              }}
            >
              {isIngesting && <Spinner />}
              {isIngesting ? "Ingerindo..." : "Ingerir"}
            </button>
          </div>
        );
      })}
    </div>
  );
}
