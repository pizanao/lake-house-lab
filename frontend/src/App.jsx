import { useState, useEffect } from "react";
import { fetchQueryHistory, logout, isLoggedIn } from "./hooks/useApi";

// Components
import { Metric } from "./components/atoms";
import QueryBar from "./components/QueryBar";
import QueryResult, { QueryHistoryItem, QueryDetail } from "./components/QueryResult";
import CatalogView from "./components/CatalogView";
import SourcesView from "./components/SourcesView";
import DbtPanel from "./components/DbtPanel";
import LineageView from "./components/LineageView";
import UploadView from "./components/UploadView";
import LoginModal from "./components/LoginModal";

// ──────────────────────────────────────────────
// Query Agent — split-pane workspace
// ──────────────────────────────────────────────

const EXAMPLE_QUESTIONS = [
  "Quantos municípios existem por região?",
  "Qual o estado com mais municípios?",
  "Liste os funcionários por departamento.",
  "Qual a média salarial por departamento?",
];

function QueryWorkspace({ queries, activeQueryId, setActiveQueryId, onResult, loggedIn, onShowLogin }) {
  // Find the explicitly selected query; fall back to the most recent one
  const displayQuery = queries.find(q => q.id != null && q.id === activeQueryId)
    || (queries.length > 0 ? queries[0] : null);

  return (
    <div style={{
      height: "calc(100vh - 200px)",
      minHeight: 500,
      display: "flex",
      flexDirection: "column",
      gap: 0,
    }}>
      {/* Top input bar */}
      <div style={{
        padding: "10px 14px",
        background: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: "10px 10px 0 0",
        display: "flex",
        alignItems: "center",
        gap: 8,
        flexShrink: 0,
      }}>
        {!loggedIn ? (
          <div style={{ fontSize: 12, color: "var(--muted)", flex: 1 }}>
            Faça{" "}
            <span onClick={onShowLogin} style={{ color: "var(--accent)", cursor: "pointer", fontWeight: 600 }}>
              login
            </span>{" "}
            para usar o Query Agent.
          </div>
        ) : (
          <QueryBar onResult={onResult} compact={true} />
        )}
      </div>

      {/* Split pane */}
      <div className="query-workspace-split" style={{
        flex: 1,
        display: "flex",
        minHeight: 0,
        border: "1px solid var(--border)",
        borderTop: "none",
        borderRadius: "0 0 10px 10px",
        overflow: "hidden",
      }}>
        {/* Left: History (30%) */}
        <div className="query-workspace-left" style={{
          width: "30%",
          flexShrink: 0,
          borderRight: "1px solid var(--border)",
          overflowY: "auto",
          background: "var(--surface)",
          display: "flex",
          flexDirection: "column",
        }}>
          {queries.length === 0 ? (
            <div style={{ padding: "20px 16px", fontSize: 12, color: "var(--muted)", textAlign: "center" }}>
              Nenhuma consulta ainda.
            </div>
          ) : (
            <>
              <div style={{
                padding: "8px 14px", fontSize: 10, fontWeight: 600, color: "var(--muted)",
                letterSpacing: 1.5, textTransform: "uppercase",
                borderBottom: "1px solid var(--border)", flexShrink: 0,
                background: "var(--surface2)",
              }}>
                Histórico — {queries.length} consulta{queries.length !== 1 ? "s" : ""}
              </div>
              {queries.map((q, i) => {
                const isActive = q.id != null
                  ? q.id === activeQueryId
                  : (i === 0 && activeQueryId === null);
                return (
                  <QueryHistoryItem
                    key={q.id || i}
                    query={q}
                    active={isActive}
                    onClick={() => setActiveQueryId(q.id ?? null)}
                  />
                );
              })}
            </>
          )}
        </div>

        {/* Right: Active result (70%) */}
        <div style={{
          flex: 1,
          overflowY: "auto",
          background: "var(--bg)",
          display: "flex",
          flexDirection: "column",
        }}>
          {displayQuery ? (
            <QueryDetail query={displayQuery} />
          ) : (
            /* Empty state */
            <div style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: "40px 32px",
              gap: 24,
            }}>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 32, marginBottom: 12 }}>🔍</div>
                <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 6 }}>Nenhuma consulta selecionada</div>
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  Digite uma pergunta na barra acima para começar.
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%", maxWidth: 420 }}>
                <div style={{ fontSize: 10, fontWeight: 600, color: "var(--muted)", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 4 }}>
                  Exemplos
                </div>
                {EXAMPLE_QUESTIONS.map((eq) => (
                  <div key={eq} style={{
                    padding: "9px 14px", background: "var(--surface)", border: "1px solid var(--border)",
                    borderRadius: 8, fontSize: 12, color: "var(--fg)", cursor: "default",
                    fontFamily: "var(--font)",
                  }}>
                    {eq}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

    </div>
  );
}

// ──────────────────────────────────────────────
// Design system (global CSS)
// ──────────────────────────────────────────────

const css = `
  :root {
    --bg:#070710; --surface:#0f0f1a; --surface2:#181828; --border:#222240;
    --fg:#eeeef6; --muted:#6e6e98; --accent:#10b981; --accent-dim:#10b98115;
    --bronze:#CD7F32; --silver:#C0C0C0; --gold:#FFD700;
    --font:'Space Grotesk',system-ui,sans-serif;
    --mono:'JetBrains Mono','SF Mono',monospace;
  }
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:var(--font);background:var(--bg);color:var(--fg)}
  ::-webkit-scrollbar{width:4px} ::-webkit-scrollbar-thumb{background:var(--border);border-radius:2px}
  @keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
  @keyframes spin{to{transform:rotate(360deg)}}
  .fade-up{animation:fadeUp .35s ease-out both}
  textarea:focus,input:focus,select:focus{outline:none;border-color:var(--accent)!important}
  button:focus{outline:none}
  /* ReactFlow overrides */
  .react-flow__attribution{display:none}
  .react-flow__controls-button{background:var(--surface)!important;border-color:var(--border)!important;color:var(--fg)!important}
  /* Query workspace responsive */
  @media(max-width:767px){
    .query-workspace-split{flex-direction:column!important}
    .query-workspace-left{width:100%!important;border-right:none!important;border-bottom:1px solid var(--border);max-height:220px}
  }
`;

const VIEWS = [
  { k: "query",   l: "Query Agent" },
  { k: "catalog", l: "Catálogo" },
  { k: "sources", l: "Fontes" },
  { k: "upload",  l: "Upload" },
  { k: "dbt",     l: "dbt" },
  { k: "lineage", l: "Lineage" },
];

export default function App() {
  const [view, setView] = useState("query");
  const [queries, setQueries] = useState([]);
  const [activeQueryId, setActiveQueryId] = useState(null);
  const [loggedIn, setLoggedIn] = useState(isLoggedIn());
  const [showLogin, setShowLogin] = useState(false);

  useEffect(() => {
    fetchQueryHistory().then(data => setQueries(data || [])).catch(() => {});
  }, []);

  const handleResult = (result) => {
    setQueries(prev => [result, ...prev]);
    setActiveQueryId(result.id ?? null);
  };

  const handleLogout = () => {
    logout();
    setLoggedIn(false);
  };

  return (
    <>
      <style>{css}</style>

      {(!loggedIn || showLogin) && (
        <LoginModal onLogin={() => { setLoggedIn(true); setShowLogin(false); }} />
      )}

      <div style={{ minHeight: "100vh", maxWidth: 1400, margin: "0 auto", padding: "0 24px" }}>
        {/* Header */}
        <header style={{
          padding: "20px 0", borderBottom: "1px solid var(--border)",
          display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, cursor: "pointer" }} onClick={() => setView("query")}>
            <div style={{
              width: 38, height: 38, borderRadius: 10, background: "var(--accent-dim)",
              display: "flex", alignItems: "center", justifyContent: "center",
              border: "1px solid #10b98130", fontSize: 20,
            }}>
              🏠
            </div>
            <div>
              <h1 style={{ fontSize: 18, fontWeight: 700, letterSpacing: -0.3 }}>LakeHouse Lab</h1>
              <p style={{ fontSize: 11, color: "var(--muted)", fontFamily: "var(--mono)" }}>dbt + DuckDB + Text-to-SQL</p>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ display: "flex", gap: 6 }}>
              {["bronze", "silver", "gold"].map(l => (
                <div key={l} style={{ width: 8, height: 8, borderRadius: "50%", background: `var(--${l})` }} title={l} />
              ))}
            </div>
            {loggedIn ? (
              <button
                onClick={handleLogout}
                style={{
                  padding: "6px 14px", background: "transparent", border: "1px solid var(--border)",
                  color: "var(--muted)", borderRadius: 6, cursor: "pointer", fontSize: 11, fontFamily: "var(--font)",
                }}
              >
                Sair
              </button>
            ) : (
              <button
                onClick={() => setShowLogin(true)}
                style={{
                  padding: "6px 14px", background: "var(--accent-dim)", border: "1px solid #10b98130",
                  color: "var(--accent)", borderRadius: 6, cursor: "pointer", fontSize: 11,
                  fontWeight: 600, fontFamily: "var(--font)",
                }}
              >
                Login
              </button>
            )}
          </div>
        </header>

        {/* Nav */}
        <nav style={{ display: "flex", gap: 0, borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
          {VIEWS.map(v => (
            <button key={v.k} onClick={() => setView(v.k)} style={{
              padding: "10px 18px", background: "transparent", border: "none",
              borderBottom: view === v.k ? "2px solid var(--accent)" : "2px solid transparent",
              color: view === v.k ? "var(--fg)" : "var(--muted)",
              cursor: "pointer", fontFamily: "var(--font)", fontSize: 12,
              fontWeight: view === v.k ? 600 : 400,
            }}>
              {v.l}
            </button>
          ))}
        </nav>

        {/* Metrics */}
        <div style={{ display: "flex", gap: 8, marginBottom: 24, flexWrap: "wrap" }}>
          <Metric label="Queries" value={queries.length} sub="text-to-SQL" />
        </div>

        {/* Main content */}
        <main>
          {view === "query" && (
            <QueryWorkspace
              queries={queries}
              activeQueryId={activeQueryId}
              setActiveQueryId={setActiveQueryId}
              onResult={handleResult}
              loggedIn={loggedIn}
              onShowLogin={() => setShowLogin(true)}
            />
          )}

          {view === "catalog" && <CatalogView />}

          {view === "sources" && <SourcesView />}

          {view === "upload" && (
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--muted)", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 16 }}>
                Upload de arquivo
              </div>
              <UploadView loggedIn={loggedIn} onShowLogin={() => setShowLogin(true)} />
            </div>
          )}

          {view === "dbt" && (
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--muted)", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 16 }}>
                Executar dbt
              </div>
              {!loggedIn ? (
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  Faça <span onClick={() => setShowLogin(true)} style={{ color: "var(--accent)", cursor: "pointer" }}>login</span> para executar o dbt.
                </div>
              ) : (
                <DbtPanel />
              )}
            </div>
          )}

          {view === "lineage" && (
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--muted)", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 16 }}>
                dbt Lineage
              </div>
              <LineageView />
            </div>
          )}
        </main>

        <footer style={{
          padding: "20px 0", marginTop: 40, borderTop: "1px solid var(--border)",
          display: "flex", justifyContent: "space-between", fontSize: 11,
          color: "var(--muted)", fontFamily: "var(--mono)",
        }}>
          <span>LakeHouse Lab v1.0 · Django + dbt + DuckDB + Text-to-SQL</span>
          <span>Daniel Pizani · 2026</span>
        </footer>
      </div>
    </>
  );
}
