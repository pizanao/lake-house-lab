import { useState } from "react";
import { runDbt } from "../hooks/useApi";
import { Spinner } from "./atoms";

export default function DbtPanel() {
  const [running, setRunning] = useState(false);
  const [lastOutput, setLastOutput] = useState("");
  const [select, setSelect] = useState("");

  const handleRun = async (command) => {
    setRunning(true);
    setLastOutput("");
    try {
      const r = await runDbt(command, select);
      setLastOutput(`dbt ${command} disparado. ${r.message || ""}`);
    } catch (e) {
      setLastOutput(`Erro: ${e.message}`);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 16, alignItems: "center" }}>
        <input
          value={select}
          onChange={e => setSelect(e.target.value)}
          placeholder="--select (opcional, ex: staging, +marts)"
          style={{
            flex: 1, padding: "10px 14px", background: "var(--surface)",
            border: "1px solid var(--border)", borderRadius: 8,
            color: "var(--fg)", fontFamily: "var(--mono)", fontSize: 12,
          }}
        />
        {["run", "build", "test"].map(cmd => (
          <button
            key={cmd}
            onClick={() => handleRun(cmd)}
            disabled={running}
            style={{
              padding: "10px 18px", background: cmd === "run" ? "var(--accent)" : "var(--accent-dim)",
              border: cmd !== "run" ? "1px solid #10b98130" : "none",
              color: cmd === "run" ? "#000" : "var(--accent)",
              borderRadius: 8, cursor: running ? "not-allowed" : "pointer",
              fontSize: 12, fontWeight: 600, fontFamily: "var(--font)",
              opacity: running ? 0.6 : 1, display: "flex", alignItems: "center", gap: 6,
            }}
          >
            {running && cmd === "run" && <Spinner />}
            dbt {cmd}
          </button>
        ))}
      </div>
      {lastOutput && (
        <div style={{
          padding: "12px 16px", background: "var(--surface2)", borderRadius: 8,
          fontFamily: "var(--mono)", fontSize: 12, color: "var(--muted)",
          border: "1px solid var(--border)",
        }}>
          {lastOutput}
        </div>
      )}
    </div>
  );
}
