import { memo, useRef, useState, useMemo, useEffect } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  useNodesState,
  useReactFlow,
  type Node,
  type NodeProps,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "dagre";
import { toPng, toSvg } from "html-to-image";
import { Link, useSearchParams } from "react-router-dom";
import type { ImportResult, TableInfo } from "../types";
import { model, badges, geo, codes, target, NA } from "../services/selectors";
import { count, qualified } from "../services/metadataProcessor";
import { read, save } from "../services/storage";
import { useApp, memory } from "../stores/app";
import { Filter } from "../components/Grid";
import { SharedMap } from "./SharedMap";
import { LayerMap } from "./LayerMap";
type Box = Node<
  { table: TableInfo; small: boolean; color: string; match: boolean },
  "table"
>;
type Layout = {
  version: string;
  nodes: { id: string; position: { x: number; y: number }; small: boolean }[];
};
const NodeView = memo(function NodeView({
  id,
  data: { table: t, small, color, match },
  selected,
}: NodeProps<Box>) {
  const flow = useReactFlow<Box>();
  return (
    <div
      className={"diagram " + (selected || match ? "chosen" : "")}
      style={{ borderTopColor: color }}
    >
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
      <div className="row">
        <small>{t.schemaName}</small>
        <button
          aria-label={"Toggle " + t.id}
          className="nodrag plain"
          onClick={() => flow.updateNodeData(id, { small: !small })}
        >
          {small ? "+" : "−"}
        </button>
        <button
          aria-label={"Remove " + t.id}
          className="nodrag plain"
          onClick={() => flow.deleteElements({ nodes: [{ id }] })}
        >
          ×
        </button>
      </div>
      <Link className="nodrag" to={target(id)}>
        {t.tableName}
      </Link>
      <p>
        {geo(t).join(", ") || NA} · SRID {codes(t).join(", ") || NA}
      </p>
      {!small && (
        <>
          {t.columns.slice(0, 15).map((c, i) => (
            <div className="attr" key={i}>
              <span title={c.name}>{c.name}</span>{" "}
              <small>
                {badges(c)} {c.dataType || NA}
              </small>
            </div>
          ))}
          {t.columns.length > 15 && (
            <Link to={target(id)}>+{t.columns.length - 15} more</Link>
          )}
          <strong>Total columns · {count(t)}</strong>
        </>
      )}
    </div>
  );
});
const nodeTypes = { table: NodeView };
export function Visualizer({ d }: { d: ImportResult }) {
  const [params] = useSearchParams();
  const column = params.get("column");
  if (column) return <SharedMap key={column} d={d} column={column} />;
  if (!params.has("canvas") && !params.has("add"))
    return (
      <ReactFlowProvider>
        <LayerMap d={d} />
      </ReactFlowProvider>
    );
  return (
    <ReactFlowProvider>
      <Canvas d={d} />
    </ReactFlowProvider>
  );
}
function relations(nodes: Box[], shared: boolean) {
  const ids = new Set(nodes.map((n) => n.id)),
    edges: Edge[] = [];
  if (shared) {
    const first = new Map<string, string>(),
      pairs = new Set<string>();
    for (const { id, data } of nodes)
      for (const c of data.table.columns) {
        const source = first.get(c.name);
        if (!source) first.set(c.name, id);
        else if (source !== id && !pairs.has(JSON.stringify([source, id]))) {
          pairs.add(JSON.stringify([source, id]));
          edges.push({
            id: "s" + edges.length,
            source,
            target: id,
            label: "Shared attribute (not a verified relationship)",
            style: { stroke: "#a15bc7", strokeDasharray: "6 5" },
          });
        }
      }
  } else
    for (const { id, data } of nodes)
      for (const c of data.table.columns)
        if (c.target && ids.has(c.target))
          edges.push({
            id: "f" + edges.length,
            source: id,
            target: c.target,
            label: "Foreign key (from metadata)",
            style: { stroke: "#2563eb" },
          });
  return edges;
}
function arrange(nodes: Box[], mode: string) {
  const list =
    mode === "Schema"
      ? [...nodes].sort((a, b) =>
          a.data.table.schemaName.localeCompare(b.data.table.schemaName),
        )
      : nodes;
  const g = new dagre.graphlib.Graph();
  if (mode === "Hierarchy") {
    g.setGraph({ rankdir: "LR", ranksep: 180 });
    g.setDefaultEdgeLabel(() => ({}));
    list.forEach((n) =>
      g.setNode(n.id, { width: 280, height: n.data.small ? 125 : 585 }),
    );
    relations(list, false).forEach((e) => g.setEdge(e.source, e.target));
    dagre.layout(g);
  }
  const cols = Math.ceil(Math.sqrt(list.length)),
    height = list.every((n) => n.data.small) ? 150 : 600;
  return list.map((n, i) => ({
    ...n,
    position:
      mode === "Hierarchy"
        ? {
            x: g.node(n.id).x - 140,
            y: g.node(n.id).y - (n.data.small ? 60 : 290),
          }
        : { x: (i % cols) * 340, y: Math.floor(i / cols) * height },
  }));
}
function Canvas({ d }: { d: ImportResult }) {
  const m = model(d),
    [nodes, update, onNodesChange] = useNodesState<Box>([]),
    flow = useReactFlow<Box>(),
    [params, change] = useSearchParams(),
    selected = useApp((s) => s.selected);
  const [shared, share] = useState(false),
    [q, query] = useState(""),
    [message, note] = useState(""),
    [ready, loaded] = useState(false),
    [exporting, capture] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const schemas = [...m.schemas.keys()];
  function make(id: string, small: boolean): Box {
    const t = m.byId.get(id)!;
    return {
      id,
      type: "table",
      position: { x: 0, y: 0 },
      data: {
        table: t,
        small,
        color:
          "hsl(" + schemas.indexOf(t.schemaName.trim()) * 137.5 + " 60% 50%)",
        match: false,
      },
    };
  }
  function fit() {
    setTimeout(() => flow.fitView({ padding: 0.18 }), 130);
  }
  function add(ids: string[], current = nodes) {
    const extra = ids.filter((id) => !current.some((n) => n.id === id)),
      total = current.length + extra.length;
    if (total > 500) {
      note("Canvas limit is 500 tables. Select fewer tables.");
      return;
    }
    if (
      total > 150 &&
      !confirm("Show " + total + " tables? Performance may decrease.")
    )
      return;
    const bottom = current.length
      ? Math.max(...current.map((n) => n.position.y + 600))
      : 0;
    const fresh = arrange(
      extra.map((id) => make(id, total > 30)),
      "Grid",
    );
    update([
      ...current,
      ...fresh.map((n) => ({
        ...n,
        position: { ...n.position, y: n.position.y + bottom },
      })),
    ]);
    note("");
    fit();
  }
  useEffect(() => {
    let ok = true;
    read<Layout>("layout")
      .catch(memory)
      .then((l) => {
        if (!ok) return;
        const saved =
          l && l.version === d.importedAt
            ? l.nodes
                .filter((n) => m.byId.has(n.id))
                .map((n) => ({ ...make(n.id, n.small), position: n.position }))
            : [];
        update(saved);
        loaded(true);
        if (params.has("add")) {
          add(selected, saved);
          change({ canvas: "1" }, { replace: true });
        } else fit();
      });
    return () => {
      ok = false;
    };
  }, [d]);
  const edges = useMemo(() => relations(nodes, shared), [nodes, shared]);
  const shown = useMemo(
    () =>
      !q
        ? nodes
        : nodes.map((n) => ({
            ...n,
            data: {
              ...n.data,
              match: qualified(n.data.table)
                .toLowerCase()
                .includes(q.toLowerCase()),
            },
          })),
    [nodes, q],
  );
  async function snapshot(svg: boolean) {
    capture(true);
    try {
      await new Promise((r) => setTimeout(r, 300));
      const el = ref.current!.querySelector<HTMLElement>(
        ".react-flow__viewport",
      )!;
      const b = flow.getNodesBounds(flow.getNodes()),
        scale = Math.min(1, 7500 / Math.max(b.width, b.height));
      const a = document.createElement("a");
      a.download = "schema." + (svg ? "svg" : "png");
      a.href = await (svg ? toSvg : toPng)(el, {
        width: Math.ceil(b.width * scale) + 80,
        height: Math.ceil(b.height * scale) + 80,
        pixelRatio: 1,
        backgroundColor: getComputedStyle(ref.current!).backgroundColor,
        style: {
          transform:
            "translate(" +
            (40 - b.x * scale) +
            "px," +
            (40 - b.y * scale) +
            "px) scale(" +
            scale +
            ")",
          transformOrigin: "0 0",
        },
      });
      a.click();
    } catch (e) {
      note("Image export failed: " + String(e));
    } finally {
      capture(false);
    }
  }
  return (
    <div ref={ref} className="canvas">
      <div className="heading">
        <h1>Schema Visualizer</h1>
        <Link className="map-action" to="/visualizer">
          All layers
        </Link>
        <Link className="map-action" to="/columns?shared=yes">
          Map shared columns →
        </Link>
        <span>{nodes.length} / 500 tables</span>
        <button
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : ref.current?.requestFullscreen()
          }
        >
          Fullscreen
        </button>
        <button
          className="primary"
          disabled={!ready}
          onClick={async () => {
            try {
              await save({
                layout: {
                  version: d.importedAt,
                  nodes: nodes.map((n) => ({
                    id: n.id,
                    position: n.position,
                    small: n.data.small,
                  })),
                },
              });
              note("Layout saved");
            } catch {
              memory();
            }
          }}
        >
          Save layout
        </button>
      </div>
      {ready && (
        <div className="tools">
          <Filter
            label="Add table"
            values={d.tables.map((t) => t.id)}
            value=""
            on={(v) => v && add([v])}
          />
          <Filter
            label="Add schema"
            values={schemas}
            value=""
            on={(v) => v && add(m.schemas.get(v)!.map((t) => t.id))}
          />
          {selected.length > 0 && (
            <button onClick={() => add(selected)}>
              Add selected ({selected.length})
            </button>
          )}
          <input
            placeholder="Find node"
            value={q}
            onChange={(e) => query(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter")
                flow.fitView({ nodes: shown.filter((n) => n.data.match) });
            }}
          />
          {["Grid", "Hierarchy", "Schema", "Reset"].map((v) => (
            <button
              key={v}
              disabled={!nodes.length}
              onClick={() => {
                update(
                  arrange(
                    v === "Reset"
                      ? nodes.map((n) => make(n.id, nodes.length > 30))
                      : nodes,
                    v,
                  ),
                );
                fit();
              }}
            >
              {v}
            </button>
          ))}
          <button
            disabled={!nodes.some((n) => n.selected)}
            onClick={() => update(nodes.filter((n) => !n.selected))}
          >
            Remove selected
          </button>
          <label>
            <input
              type="checkbox"
              checked={shared}
              onChange={(e) => share(e.target.checked)}
            />{" "}
            Shared attributes
          </label>
          {["PNG", "SVG"].map((v) => (
            <button
              key={v}
              disabled={!nodes.length || exporting}
              onClick={() => snapshot(v === "SVG")}
            >
              {v}
            </button>
          ))}
        </div>
      )}
      <small>
        {message} {!nodes.length ? "Add a table or schema to start. " : ""}
        {shared
          ? "Shared attribute (not a verified relationship)"
          : !m.columns.some((x) => x.c.target)
            ? "No explicit relationships found in the metadata."
            : "Only verified foreign keys are shown."}
      </small>
      <div className="flow">
        <ReactFlow<Box>
          nodes={shown}
          nodeTypes={nodeTypes}
          edges={edges}
          onNodesChange={onNodesChange}
          onlyRenderVisibleElements={!exporting}
          nodesConnectable={false}
          edgesReconnectable={false}
          minZoom={0.01}
          multiSelectionKeyCode="Shift"
        >
          <Background />
          <Controls />
          <MiniMap pannable zoomable />
        </ReactFlow>
      </div>
    </div>
  );
}
