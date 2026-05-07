import { useState, useEffect, useRef, useMemo } from "react";
import { postQuery, fetchCatalogSchema } from "../hooks/useApi";
import { Spinner } from "./atoms";

const PROVIDER_OPTIONS = [
  { value: "anthropic", label: "Claude (Anthropic)" },
  { value: "ollama", label: "Ollama (local)" },
];

const MODEL_OPTIONS = {
  anthropic: [
    { value: "", label: "Padrão (.env)" },
    { value: "claude-sonnet-4-20250514", label: "claude-sonnet-4" },
    { value: "claude-haiku-4-5-20251001", label: "claude-haiku-4" },
  ],
  ollama: [
    { value: "", label: "Padrão (.env)" },
    { value: "llama3", label: "llama3" },
    { value: "mistral", label: "mistral" },
    { value: "qwen2.5-coder", label: "qwen2.5-coder" },
    { value: "deepseek-r1", label: "deepseek-r1" },
  ],
};

export default function QueryBar({ onResult, compact = false }) {
  const [question, setQuestion] = useState("");
  const [provider, setProvider] = useState("");
  const [model, setModel] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [schema, setSchema] = useState({});
  const [suggestions, setSuggestions] = useState([]);
  const [activeIdx, setActiveIdx] = useState(-1);
  const inputRef = useRef(null);

  useEffect(() => {
    fetchCatalogSchema().then(s => setSchema(s)).catch(() => {});
  }, []);

  const allSuggestions = useMemo(() => {
    const tables = Object.keys(schema);
    const cols = tables.flatMap(t => schema[t].map(c => `${t}.${c}`));
    return [...tables, ...cols];
  }, [schema]);

  const handleInputChange = (e) => {
    const val = e.target.value;
    setQuestion(val);
    const pos = e.target.selectionStart ?? val.length;
    const before = val.slice(0, pos);
    const match = before.match(/[\w.]+$/);
    const word = match ? match[0] : "";
    if (word.length >= 2) {
      const lower = word.toLowerCase();
      const filtered = allSuggestions.filter(s => s.toLowerCase().startsWith(lower) && s.toLowerCase() !== lower);
      setSuggestions(filtered.slice(0, 6));
      setActiveIdx(-1);
    } else {
      setSuggestions([]);
    }
  };

  const applySuggestion = (suggestion) => {
    const pos = inputRef.current?.selectionStart ?? question.length;
    const before = question.slice(0, pos);
    const after = question.slice(pos);
    const wordStart = before.search(/[\w.]+$/);
    const newText = (wordStart >= 0 ? before.slice(0, wordStart) : before) + suggestion + after;
    setQuestion(newText);
    setSuggestions([]);
    setActiveIdx(-1);
    setTimeout(() => {
      const newPos = (wordStart >= 0 ? wordStart : before.length) + suggestion.length;
      inputRef.current?.setSelectionRange(newPos, newPos);
      inputRef.current?.focus();
    }, 0);
  };

  const handleProviderChange = (val) => { setProvider(val); setModel(""); };

  const handleSubmit = async () => {
    if (!question.trim()) return;
    setSuggestions([]);
    setLoading(true);
    setErrorMsg("");
    try {
      const result = await postQuery(question, { provider: provider || null, model: model || null });
      onResult?.(result);
    } catch (e) {
      setErrorMsg(e.message === "HTTP 401" ? "Faça login para usar o Query Agent." : e.message);
    } finally {
      setLoading(false);
      setQuestion("");
    }
  };

  const handleKeyDown = (e) => {
    if (suggestions.length > 0) {
      if (e.key === "ArrowDown") { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, suggestions.length - 1)); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, -1)); return; }
      if ((e.key === "Tab" || e.key === "Enter") && activeIdx >= 0) {
        e.preventDefault();
        applySuggestion(suggestions[activeIdx]);
        return;
      }
      if (e.key === "Escape") { setSuggestions([]); return; }
    }
    if (e.key === "Enter") handleSubmit();
  };

  const selectStyle = {
    padding: "12px 10px", background: "var(--surface)",
    border: "1px solid var(--border)", borderRadius: 10,
    color: "var(--fg)", fontFamily: "var(--font)", fontSize: 12, cursor: "pointer",
  };

  const modelChoices = MODEL_OPTIONS[provider] || MODEL_OPTIONS.anthropic;

  const inputPadding = compact ? "9px 14px" : "12px 16px";
  const btnPadding = compact ? "9px 18px" : "12px 24px";
  const selectPaddingCompact = { ...selectStyle, padding: "9px 8px", fontSize: 11 };

  if (compact) {
    return (
      <div style={{ display: "flex", gap: 8, alignItems: "center", flex: 1, position: "relative" }}>
        <select value={provider} onChange={e => handleProviderChange(e.target.value)} style={selectPaddingCompact}>
          <option value="">Provider</option>
          {PROVIDER_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <select value={model} onChange={e => setModel(e.target.value)} style={selectPaddingCompact}>
          {modelChoices.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <div style={{ flex: 1, position: "relative" }}>
          <input
            ref={inputRef}
            value={question}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onBlur={() => setTimeout(() => setSuggestions([]), 150)}
            placeholder="Pergunte algo sobre os dados..."
            style={{
              width: "100%", padding: inputPadding, background: "var(--surface)",
              border: "1px solid var(--border)", borderRadius: 10,
              color: "var(--fg)", fontFamily: "var(--font)", fontSize: 13,
            }}
          />
          {suggestions.length > 0 && (
            <div style={{
              position: "absolute", top: "100%", left: 0, right: 0, zIndex: 50,
              background: "var(--surface2)", border: "1px solid var(--border)",
              borderRadius: 8, marginTop: 4, overflow: "hidden", boxShadow: "0 8px 24px #00000060",
            }}>
              {suggestions.map((s, i) => {
                const isTable = !s.includes(".");
                return (
                  <div
                    key={s}
                    onMouseDown={() => applySuggestion(s)}
                    style={{
                      padding: "8px 14px", cursor: "pointer", fontSize: 12,
                      fontFamily: "var(--mono)", display: "flex", alignItems: "center", gap: 10,
                      background: i === activeIdx ? "var(--accent-dim)" : "transparent",
                      borderBottom: i < suggestions.length - 1 ? "1px solid var(--border)" : "none",
                    }}
                  >
                    <span style={{
                      fontSize: 9, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase",
                      color: isTable ? "var(--gold)" : "var(--accent)", opacity: 0.8, minWidth: 30,
                    }}>
                      {isTable ? "TBL" : "COL"}
                    </span>
                    <span style={{ color: "var(--fg)" }}>{s}</span>
                  </div>
                );
              })}
              <div style={{ padding: "4px 14px", fontSize: 10, color: "var(--muted)", borderTop: "1px solid var(--border)" }}>
                ↑↓ navegar · Tab/Enter selecionar · Esc fechar
              </div>
            </div>
          )}
        </div>
        <button
          onClick={handleSubmit}
          disabled={loading || !question.trim()}
          style={{
            padding: btnPadding, background: "var(--accent)", border: "none", color: "#000",
            borderRadius: 10, cursor: "pointer", fontSize: 13, fontWeight: 700,
            fontFamily: "var(--font)", opacity: loading || !question.trim() ? 0.5 : 1,
            display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap",
          }}
        >
          {loading ? <><Spinner /> …</> : "Consultar"}
        </button>
        {errorMsg && (
          <div style={{ position: "absolute", top: "100%", left: 0, marginTop: 4, fontSize: 12, color: "#ef4444", zIndex: 10 }}>
            {errorMsg}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <select value={provider} onChange={e => handleProviderChange(e.target.value)} style={selectStyle}>
          <option value="">Provider (padrão)</option>
          {PROVIDER_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <select value={model} onChange={e => setModel(e.target.value)} style={selectStyle}>
          {modelChoices.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      <div style={{ display: "flex", gap: 8, position: "relative" }}>
        <div style={{ flex: 1, position: "relative" }}>
          <input
            ref={inputRef}
            value={question}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onBlur={() => setTimeout(() => setSuggestions([]), 150)}
            placeholder="Pergunte algo sobre os dados... (ex: Quantos municípios por região?)"
            style={{
              width: "100%", padding: "12px 16px", background: "var(--surface)",
              border: "1px solid var(--border)", borderRadius: 10,
              color: "var(--fg)", fontFamily: "var(--font)", fontSize: 13,
            }}
          />
          {suggestions.length > 0 && (
            <div style={{
              position: "absolute", top: "100%", left: 0, right: 0, zIndex: 50,
              background: "var(--surface2)", border: "1px solid var(--border)",
              borderRadius: 8, marginTop: 4, overflow: "hidden", boxShadow: "0 8px 24px #00000060",
            }}>
              {suggestions.map((s, i) => {
                const isTable = !s.includes(".");
                return (
                  <div
                    key={s}
                    onMouseDown={() => applySuggestion(s)}
                    style={{
                      padding: "8px 14px", cursor: "pointer", fontSize: 12,
                      fontFamily: "var(--mono)", display: "flex", alignItems: "center", gap: 10,
                      background: i === activeIdx ? "var(--accent-dim)" : "transparent",
                      borderBottom: i < suggestions.length - 1 ? "1px solid var(--border)" : "none",
                    }}
                  >
                    <span style={{
                      fontSize: 9, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase",
                      color: isTable ? "var(--gold)" : "var(--accent)", opacity: 0.8, minWidth: 30,
                    }}>
                      {isTable ? "TBL" : "COL"}
                    </span>
                    <span style={{ color: "var(--fg)" }}>{s}</span>
                  </div>
                );
              })}
              <div style={{ padding: "4px 14px", fontSize: 10, color: "var(--muted)", borderTop: "1px solid var(--border)" }}>
                ↑↓ navegar · Tab/Enter selecionar · Esc fechar
              </div>
            </div>
          )}
        </div>
        <button
          onClick={handleSubmit}
          disabled={loading || !question.trim()}
          style={{
            padding: "12px 24px", background: "var(--accent)", border: "none", color: "#000",
            borderRadius: 10, cursor: "pointer", fontSize: 13, fontWeight: 700,
            fontFamily: "var(--font)", opacity: loading || !question.trim() ? 0.5 : 1,
            display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap",
          }}
        >
          {loading ? <><Spinner /> Consultando</> : "Consultar"}
        </button>
      </div>
      {errorMsg && <div style={{ marginTop: 6, fontSize: 12, color: "#ef4444" }}>{errorMsg}</div>}
    </div>
  );
}
