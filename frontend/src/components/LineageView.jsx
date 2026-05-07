import { useState, useEffect, useCallback } from "react";
import { ReactFlow, Background, Controls, MiniMap, useNodesState, useEdgesState } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { fetchDbtLineage } from "../hooks/useApi";

const LAYER_ORDER = ["staging", "intermediate", "marts"];
const LAYER_COLOR = {
  staging: "#CD7F32",
  intermediate: "#C0C0C0",
  marts: "#FFD700",
};
const LAYER_X = { staging: 0, intermediate: 340, marts: 680 };
const NODE_HEIGHT = 90;
const NODE_WIDTH = 200;

function buildReactFlowGraph(data) {
  const nodesByLayer = { staging: [], intermediate: [], marts: [] };
  data.nodes.forEach(n => {
    if (nodesByLayer[n.layer]) nodesByLayer[n.layer].push(n);
  });

  const rfNodes = data.nodes.map(n => {
    const layerNodes = nodesByLayer[n.layer] || [];
    const idx = layerNodes.findIndex(ln => ln.id === n.id);
    const color = LAYER_COLOR[n.layer] || "#6e6e98";

    return {
      id: n.id,
      type: "default",
      position: {
        x: LAYER_X[n.layer] ?? 0,
        y: idx * (NODE_HEIGHT + 20) + 60,
      },
      data: { label: n.name, description: n.description, layer: n.layer },
      style: {
        background: "#0f0f1a",
        border: `1px solid ${color}50`,
        borderRadius: 10,
        color: "#eeeef6",
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 12,
        fontWeight: 600,
        padding: "10px 14px",
        width: NODE_WIDTH,
        boxShadow: `0 0 12px ${color}20`,
      },
    };
  });

  const rfEdges = data.edges.map(e => ({
    id: `${e.source}->${e.target}`,
    source: e.source,
    target: e.target,
    type: "smoothstep",
    animated: true,
    style: { stroke: "#222240", strokeWidth: 1.5 },
    markerEnd: { type: "arrowclosed", color: "#10b981", width: 12, height: 12 },
  }));

  return { rfNodes, rfEdges };
}

export default function LineageView() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [emptyMsg, setEmptyMsg] = useState("");
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  useEffect(() => {
    fetchDbtLineage()
      .then(data => {
        if (!data?.nodes?.length) {
          setEmptyMsg(data?.error || "Nenhum modelo encontrado. Execute dbt run para gerar o manifest.");
          return;
        }
        const { rfNodes, rfEdges } = buildReactFlowGraph(data);
        setNodes(rfNodes);
        setEdges(rfEdges);
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ color: "var(--muted)", fontSize: 13 }}>Carregando lineage...</div>;
  if (error) return <div style={{ color: "#ef4444", fontSize: 13 }}>{error}</div>;
  if (emptyMsg) return <div style={{ color: "var(--muted)", fontSize: 13 }}>{emptyMsg}</div>;

  // Calcula altura dinâmica baseada no máximo de nós por coluna
  const maxPerLayer = Math.max(
    nodes.filter(n => n.data.layer === "staging").length,
    nodes.filter(n => n.data.layer === "intermediate").length,
    nodes.filter(n => n.data.layer === "marts").length,
    1,
  );
  const canvasHeight = Math.max(300, maxPerLayer * (NODE_HEIGHT + 20) + 120);

  return (
    <div style={{ width: "100%", height: canvasHeight, borderRadius: 10, overflow: "hidden", border: "1px solid var(--border)" }}>
      {/* Legenda de layers */}
      <div style={{
        position: "absolute", zIndex: 10, top: 12, left: 12, display: "flex", gap: 16, pointerEvents: "none",
      }}>
        {LAYER_ORDER.map(l => (
          <div key={l} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10 }}>
            <div style={{ width: 8, height: 8, borderRadius: "50%", background: LAYER_COLOR[l] }} />
            <span style={{ color: LAYER_COLOR[l], fontWeight: 600, textTransform: "uppercase", letterSpacing: 1 }}>{l}</span>
          </div>
        ))}
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesDraggable={true}
        nodesConnectable={false}
        style={{ background: "#070710" }}
      >
        <Background color="#222240" gap={20} size={1} />
        <Controls style={{ button: { background: "#0f0f1a", border: "1px solid #222240", color: "#eeeef6" } }} />
        <MiniMap
          nodeColor={n => LAYER_COLOR[n.data?.layer] || "#6e6e98"}
          style={{ background: "#0f0f1a", border: "1px solid #222240" }}
        />
      </ReactFlow>
    </div>
  );
}
