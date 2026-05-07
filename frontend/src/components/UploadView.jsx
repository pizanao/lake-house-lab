import { useState, useRef } from "react";
import { postUpload } from "../hooks/useApi";
import { Spinner } from "./atoms";

export default function UploadView({ loggedIn, onShowLogin }) {
  const [file, setFile] = useState(null);
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const fileInputRef = useRef(null);

  const setFileAndName = (f) => {
    setFile(f);
    setResult(null);
    const slug = f.name.replace(/\.(csv|json)$/i, "").replace(/[^a-z0-9_-]/gi, "-").toLowerCase();
    setName(slug);
    setDisplayName(f.name.replace(/\.(csv|json)$/i, ""));
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f && (f.name.endsWith(".csv") || f.name.endsWith(".json"))) setFileAndName(f);
  };

  const handleSubmit = async () => {
    if (!file || !name.trim()) return;
    setUploading(true);
    setResult(null);
    try {
      const r = await postUpload(file, name.trim(), displayName.trim());
      setResult({ ok: true, message: r.message });
      setFile(null);
      setName("");
      setDisplayName("");
    } catch (e) {
      setResult({ ok: false, message: e.message === "HTTP 401" ? "Faça login para fazer upload." : e.message });
    } finally {
      setUploading(false);
    }
  };

  const inputStyle = {
    width: "100%", padding: "10px 14px", background: "var(--surface)",
    border: "1px solid var(--border)", borderRadius: 8,
    color: "var(--fg)", fontFamily: "var(--font)", fontSize: 13,
  };

  if (!loggedIn) return (
    <div style={{ fontSize: 13, color: "var(--muted)" }}>
      Faça <span onClick={onShowLogin} style={{ color: "var(--accent)", cursor: "pointer" }}>login</span> para fazer upload de arquivos.
    </div>
  );

  return (
    <div style={{ maxWidth: 560 }}>
      <div
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        style={{
          padding: "40px 24px", borderRadius: 12, cursor: "pointer", textAlign: "center",
          border: `2px dashed ${dragging ? "var(--accent)" : "var(--border)"}`,
          background: dragging ? "var(--accent-dim)" : "var(--surface)",
          transition: "all 0.15s", marginBottom: 16,
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.json"
          style={{ display: "none" }}
          onChange={e => e.target.files[0] && setFileAndName(e.target.files[0])}
        />
        {file ? (
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--accent)", marginBottom: 4 }}>{file.name}</div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>{(file.size / 1024).toFixed(1)} KB</div>
          </div>
        ) : (
          <div>
            <div style={{ fontSize: 28, marginBottom: 8 }}>📂</div>
            <div style={{ fontSize: 13, color: "var(--muted)" }}>Solte um arquivo CSV ou JSON aqui</div>
            <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 4 }}>ou clique para selecionar</div>
          </div>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
        <div>
          <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>Nome da fonte (slug)</label>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="ex: minha-planilha" style={inputStyle} />
        </div>
        <div>
          <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>Nome de exibição (opcional)</label>
          <input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="ex: Minha Planilha" style={inputStyle} />
        </div>
      </div>

      <button
        onClick={handleSubmit}
        disabled={uploading || !file || !name.trim()}
        style={{
          padding: "11px 28px", background: "var(--accent)", border: "none", color: "#000",
          borderRadius: 8, cursor: "pointer", fontWeight: 700, fontFamily: "var(--font)",
          fontSize: 13, opacity: uploading || !file || !name.trim() ? 0.5 : 1,
          display: "flex", alignItems: "center", gap: 8,
        }}
      >
        {uploading ? <><Spinner /> Enviando...</> : "Fazer upload e ingerir"}
      </button>

      {result && (
        <div style={{
          marginTop: 14, padding: "10px 14px", borderRadius: 8, fontSize: 12,
          background: result.ok ? "var(--accent-dim)" : "#ef444415",
          border: `1px solid ${result.ok ? "#10b98130" : "#ef444430"}`,
          color: result.ok ? "var(--accent)" : "#ef4444",
        }}>
          {result.message}
        </div>
      )}
    </div>
  );
}
