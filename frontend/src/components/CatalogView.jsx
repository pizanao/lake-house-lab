import { useState, useEffect, useCallback } from "react";
import { fetchCatalogTables, fetchTableProfile } from "../hooks/useApi";
import { formatNumber } from "../utils/formatters";
import { Badge } from "./atoms";

export default function CatalogView() {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [profiles, setProfiles] = useState({});

  useEffect(() => {
    fetchCatalogTables()
      .then(data => {
        const enriched = data.map(t => ({
          ...t,
          // Inferir layer: schema field (do novo connector) ou prefixo do nome
          layer: t.schema === "gold" ? "gold"
               : t.schema === "silver" ? "silver"
               : t.name.startsWith("gold_") ? "gold"
               : t.name.startsWith("silver_") ? "silver"
               : "bronze",
        }));
        setTables(enriched);
      })
      .catch(() => setTables([]))
      .finally(() => setLoading(false));
  }, []);

  const toggleExpand = useCallback(async (name) => {
    if (expanded === name) { setExpanded(null); return; }
    setExpanded(name);
    if (!profiles[name]) {
      try {
        const p = await fetchTableProfile(name);
        setProfiles(prev => ({ ...prev, [name]: p }));
      } catch (_) {}
    }
  }, [expanded, profiles]);

  const layers = ["bronze", "silver", "gold"];

  if (loading) return <div style={{ color: "var(--muted)", fontSize: 13 }}>Carregando catálogo...</div>;
  if (!tables.length) return (
    <div style={{ color: "var(--muted)", fontSize: 13 }}>
      Nenhuma tabela encontrada. Ingira dados e execute o dbt para popular o catálogo.
    </div>
  );

  return (
    <div>
      {layers.map(layer => {
        const layerTables = tables.filter(t => t.layer === layer);
        if (!layerTables.length) return null;
        return (
          <div key={layer} style={{ marginBottom: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <Badge layer={layer} />
              <span style={{ fontSize: 12, color: "var(--muted)" }}>
                {layerTables.length} tabela{layerTables.length > 1 ? "s" : ""}
              </span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {layerTables.map(t => {
                const profile = profiles[t.name];
                const isOpen = expanded === t.name;
                return (
                  <div key={t.name} className="fade-up" style={{
                    background: "var(--surface)", borderRadius: 10, border: "1px solid var(--border)",
                    overflow: "hidden",
                  }}>
                    <div
                      onClick={() => toggleExpand(t.name)}
                      style={{
                        padding: "14px 18px", cursor: "pointer",
                        display: "flex", justifyContent: "space-between", alignItems: "center",
                      }}
                    >
                      <div>
                        <span style={{ fontFamily: "var(--mono)", fontSize: 13, fontWeight: 500 }}>{t.name}</span>
                        {profile && (
                          <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 4 }}>
                            {profile.columns.map(c => c.name).join(", ")}
                          </div>
                        )}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        {profile && (
                          <span style={{ fontFamily: "var(--mono)", fontSize: 12, color: "var(--accent)" }}>
                            {formatNumber(profile.row_count)} rows
                          </span>
                        )}
                        <span style={{ color: "var(--muted)", fontSize: 16 }}>{isOpen ? "▲" : "▼"}</span>
                      </div>
                    </div>
                    {isOpen && profile && (
                      <div style={{ borderTop: "1px solid var(--border)", overflowX: "auto" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, fontFamily: "var(--mono)" }}>
                          <thead>
                            <tr>
                              {["coluna", "tipo", "nulls%", "distintos", "min", "max"].map(h => (
                                <th key={h} style={{ padding: "6px 12px", textAlign: "left", borderBottom: "1px solid var(--border)", color: "var(--muted)", fontWeight: 500 }}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {profile.columns.map(c => (
                              <tr key={c.name} style={{ borderBottom: "1px solid var(--border)" }}>
                                <td style={{ padding: "6px 12px", color: "var(--accent)" }}>{c.name}</td>
                                <td style={{ padding: "6px 12px", color: "var(--muted)" }}>{c.dtype}</td>
                                <td style={{ padding: "6px 12px" }}>{c.null_pct ?? "-"}%</td>
                                <td style={{ padding: "6px 12px" }}>{c.distinct_count ?? "-"}</td>
                                <td style={{ padding: "6px 12px" }}>{c.min ?? "-"}</td>
                                <td style={{ padding: "6px 12px" }}>{c.max ?? "-"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
