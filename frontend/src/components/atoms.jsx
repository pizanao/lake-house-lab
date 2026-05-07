import { LAYER_COLORS } from "../utils/formatters";

export function Badge({ layer }) {
  const c = LAYER_COLORS[layer] || { color: "#6e6e98", bg: "#6e6e9818" };
  return (
    <span style={{
      padding: "2px 10px", borderRadius: 4, fontSize: 10, fontWeight: 600,
      fontFamily: "var(--mono)", color: c.color, background: c.bg,
      border: `1px solid ${c.color}30`, textTransform: "uppercase", letterSpacing: 1,
    }}>
      {layer}
    </span>
  );
}

export function Metric({ label, value, sub, color = "var(--accent)" }) {
  return (
    <div style={{
      padding: "16px 18px", background: "var(--surface)", borderRadius: 10,
      border: "1px solid var(--border)", flex: 1, minWidth: 130,
    }}>
      <div style={{ fontSize: 10, color: "var(--muted)", marginBottom: 6, letterSpacing: 1.5, textTransform: "uppercase", fontWeight: 500 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "var(--mono)", color, lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

export function Spinner() {
  return (
    <span style={{
      display: "inline-block", width: 14, height: 14,
      border: "2px solid var(--border)", borderTopColor: "var(--accent)",
      borderRadius: "50%", animation: "spin 0.7s linear infinite",
    }} />
  );
}
