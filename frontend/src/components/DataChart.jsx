import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line,
} from "recharts";

const CHART_COLORS = [
  "#10b981", "#3b82f6", "#f59e0b", "#ef4444",
  "#8b5cf6", "#ec4899", "#06b6d4", "#84cc16",
];

const tooltipStyle = {
  contentStyle: { background: "#181828", border: "1px solid #222240", borderRadius: 8, fontSize: 12, color: "#eeeef6" },
};

export default function DataChart({ query }) {
  if (!query.result_preview?.length || query.chart_type === "none") return null;

  const cols = query.result_columns;
  const rows = query.result_preview;
  const data = rows.map(r => {
    const obj = {};
    cols.forEach((c, i) => { obj[c] = r[i]; });
    return obj;
  });
  const labelKey = cols[0];
  const valueKey = cols.length > 1 ? cols[1] : cols[0];

  if (query.chart_type === "pie") {
    return (
      <ResponsiveContainer width="100%" height={200}>
        <PieChart>
          <Pie data={data} dataKey={valueKey} nameKey={labelKey} cx="50%" cy="50%" outerRadius={80} label={({ name }) => name}>
            {data.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
          </Pie>
          <Tooltip {...tooltipStyle} />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  if (query.chart_type === "line") {
    return (
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={data}>
          <XAxis dataKey={labelKey} tick={{ fill: "#6e6e98", fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: "#6e6e98", fontSize: 11 }} axisLine={false} tickLine={false} width={50} />
          <Tooltip {...tooltipStyle} />
          <Line type="monotone" dataKey={valueKey} stroke="var(--accent)" strokeWidth={2} dot={{ fill: "var(--accent)", r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} barGap={4}>
        <XAxis dataKey={labelKey} tick={{ fill: "#6e6e98", fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: "#6e6e98", fontSize: 11 }} axisLine={false} tickLine={false} width={55} />
        <Tooltip {...tooltipStyle} />
        <Bar dataKey={valueKey} fill="var(--accent)" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
