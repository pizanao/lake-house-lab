import { useState } from "react";
import { login } from "../hooks/useApi";
import { Spinner } from "./atoms";

export default function LoginModal({ onLogin }) {
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErr("");
    try {
      await login(user, pass);
      onLogin();
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: "100%", padding: "10px 12px", background: "var(--bg)",
    border: "1px solid var(--border)", borderRadius: 8,
    color: "var(--fg)", fontFamily: "var(--font)", fontSize: 13,
  };

  return (
    <div style={{
      position: "fixed", inset: 0, background: "#070710",
      display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100,
    }}>
      <form onSubmit={handleSubmit} style={{
        background: "var(--surface)", borderRadius: 14, border: "1px solid var(--border)",
        padding: "32px 36px", width: 340, display: "flex", flexDirection: "column", gap: 14,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 22 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 8, background: "var(--accent-dim)",
            display: "flex", alignItems: "center", justifyContent: "center",
            border: "1px solid var(--accent)30", fontSize: 18,
          }}>🏠</div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>LakeHouse Lab</div>
            <div style={{ fontSize: 11, color: "var(--muted)" }}>Informe suas credenciais.</div>
          </div>
        </div>
        {[["Usuário", user, setUser, "text"], ["Senha", pass, setPass, "password"]].map(([label, val, setter, type]) => (
          <div key={label}>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>{label}</label>
            <input type={type} value={val} onChange={e => setter(e.target.value)} style={inputStyle} />
          </div>
        ))}
        {err && <div style={{ fontSize: 12, color: "#ef4444" }}>{err}</div>}
        <button
          type="submit"
          disabled={loading}
          style={{
            padding: "11px", background: "var(--accent)", border: "none", color: "#000",
            borderRadius: 8, cursor: "pointer", fontWeight: 700, fontFamily: "var(--font)",
            opacity: loading ? 0.6 : 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
          }}
        >
          {loading ? <><Spinner /> Entrando...</> : "Entrar"}
        </button>
      </form>
    </div>
  );
}
