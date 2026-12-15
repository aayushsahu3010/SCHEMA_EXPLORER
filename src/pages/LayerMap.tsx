import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  Background,
  Controls,
  ReactFlow,
  useReactFlow,
  useViewport,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { Link } from "react-router-dom";
import {
  ChevronDown,
  ChevronRight,
  Layers3,
  Maximize2,
  Search,
  Table2,
  CheckSquare,
  Square,
  FileSpreadsheet,
  X,
} from "lucide-react";
import type { ImportResult, TableInfo } from "../types";
import { connections, inScope, pack, type Scope } from "../services/layers";
import { model, target } from "../services/selectors";
import { qualified } from "../services/metadataProcessor";
import { Filter } from "../components/Grid";
import { ColumnReport } from "./ColumnReport";
import "../styles/layers.css";

const modes: Scope[] = ["All connections", "Same layer", "Different layers"];
const colors = [
  "#3269d9",
  "#078779",
  "#8852bf",
  "#b86616",
  "#c34b72",
  "#3289ac",
];
type Point = { x: number; y: number };
type Diagram = Node<{ content: React.ReactNode }, "layers">;
function DiagramView({ data }: NodeProps<Diagram>) {
  const compact = useViewport().zoom < 0.6;
  return <div className={compact ? "mini-layers" : ""}>{data.content}</div>;
}
const nodeTypes = { layers: DiagramView };
function curve(a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  return Math.abs(dx) > Math.abs(dy)
    ? `M${a.x},${a.y}c${dx * 0.45},0 ${dx * 0.55},${dy} ${dx},${dy}`
    : `M${a.x},${a.y}c0,${dy * 0.45} ${dx},${dy * 0.55} ${dx},${dy}`;
}
export function LayerMap({ d }: { d: ImportResult }) {
  const m = model(d),
    flow = useReactFlow(),
    root = useRef<HTMLDivElement>(null);
  const [drawAll, draw] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, mark] = useState(new Set<TableInfo>());
  const [hidden, hide] = useState(new Set<TableInfo>());
  const [report, showReport] = useState(false);
  function toggleTable(t: TableInfo) {
    const next = new Set(selected);
    if (!next.delete(t)) next.add(t);
    mark(next);
  }
  function changeVisibility(next: Set<TableInfo>, keep = false) {
    reset();
    go(0);
    pick("");
    hide(next);
    fold(new Set());
    if (!keep) mark(new Set());
    setSelecting(false);
  }
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scope, mode] = useState<Scope>("All connections"),
    [field, pick] = useState(""),
    [q, search] = useState(""),
    [closed, fold] = useState(new Set<string>()),
    [source, select] = useState<TableInfo>(),
    [dest, choose] = useState<TableInfo>(),
    [page, go] = useState(0);
  const fields = useMemo(
    () =>
      [...m.groups]
        .filter(([, g]) => g.some((x) => x.t !== g[0].t))
        .map(([k]) => k),
    [m],
  );
  const available = useMemo(
    () =>
      d.tables.filter(
        (t) =>
          !hidden.has(t) && (!field || t.columns.some((c) => c.name === field)),
      ),
    [field, d, hidden],
  );
  const tables = useMemo(
    () => available.slice(page * 500, page * 500 + 500),
    [available, page],
  );
  const layers = useMemo(() => pack(tables, closed), [tables, closed]);
  const all = useMemo(() => connections(tables, field), [tables, field]);
  const pairs = useMemo(
    () => all.filter((p) => inScope(p, scope)),
    [all, scope],
  );
  const width = Math.max(1, ...layers.map((l) => l.x + l.width)),
    height = Math.max(1, ...layers.map((l) => l.y + l.height));
  const groups = new Map(layers.map((l) => [l.name, l]));
  const find = (t: TableInfo) => groups.get(t.schemaName.trim())!;
  const positions = new Map(
    layers.flatMap((l) => l.positions.map((p) => [p.t, p] as const)),
  );
  const point = (t: TableInfo): Point => {
    const g = find(t),
      p = positions.get(t)!;
    return g.collapsed
      ? { x: g.x + g.width / 2, y: g.y + 36 }
      : { x: p.x + 104, y: p.y + 16 };
  };
  const counts = useMemo(() => {
    const totals = new Map<TableInfo, number>(),
      within = new Map<string, number>(),
      between = new Map<string, { a: string; b: string; n: number }>();
    for (const { a, b, cross } of pairs) {
      for (const t of [a, b]) totals.set(t, (totals.get(t) || 0) + 1);
      const s = a.schemaName.trim(),
        t = b.schemaName.trim();
      if (!cross) {
        within.set(s, (within.get(s) || 0) + 1);
        continue;
      }
      const key = JSON.stringify([s, t].sort());
      if (!between.has(key)) between.set(key, { a: s, b: t, n: 0 });
      between.get(key)!.n++;
    }
    return { totals, within, between };
  }, [pairs]);
  const links = useMemo(
    () =>
      source
        ? pairs
            .filter((p) => p.a === source || p.b === source)
            .map((p) => ({
              t: p.a === source ? p.b : p.a,
              names: p.names,
              cross: p.cross,
            }))
            .sort(
              (a, b) =>
                b.names.length - a.names.length ||
                qualified(a.t).localeCompare(qualified(b.t)),
            )
        : [],
    [source, pairs],
  );
  const neighbors = new Set(links.map((l) => l.t));
  const filtered = tables.filter((t) =>
    qualified(t).toLowerCase().includes(q.trim().toLowerCase()),
  );
  const overview = !source && pairs.length > 80;
  const detailed = overview && drawAll;
  useEffect(() => {
    const el = canvas.current,
      ctx = el?.getContext("2d");
    if (!el || !ctx || !overview) return;
    const scale = Math.min(
      1,
      (detailed ? 1800 : 4000) / Math.max(width, height),
    );
    el.width = Math.ceil(width * scale);
    el.height = Math.ceil(height * scale);
    // Accumulate dense dashed links in pixels instead of sending millions
    // of individual dash segments to the browser's vector renderer.
    if (detailed && pairs.length > 1000) {
      const image = ctx.createImageData(el.width, el.height);
      const internal = new Uint16Array(el.width * el.height);
      const external = new Uint16Array(internal.length);
      for (const { a, b, cross } of pairs) {
        const p = point(a),
          q = point(b),
          dx = (q.x - p.x) * scale,
          dy = (q.y - p.y) * scale;
        const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
        const pixels = cross ? external : internal;
        for (let i = 0; i < steps; i++) {
          if ((i & 7) > 4) continue;
          const x = Math.floor(p.x * scale + (i * dx) / steps),
            y = Math.floor(p.y * scale + (i * dy) / steps);
          pixels[y * el.width + x]++;
        }
      }
      for (let i = 0; i < internal.length; i++) {
        const total = internal[i] + external[i];
        if (!total) continue;
        const blend = external[i] / total;
        image.data.set(
          [
            40 + 112 * blend,
            122 - 32 * blend,
            218 - 9 * blend,
            Math.min(205, 55 + Math.log2(total) * 23),
          ],
          i * 4,
        );
      }
      ctx.putImageData(image, 0, 0);
      return;
    }
    ctx.scale(scale, scale);
    const used = new Set<TableInfo>();
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = detailed ? 1.2 : 3;
    ctx.globalAlpha = detailed
      ? Math.min(0.4, 10 / Math.sqrt(pairs.length))
      : 0.8;
    for (const { a, b, cross } of pairs) {
      if (!detailed && (cross || (used.has(a) && used.has(b)))) continue;
      if (!detailed) {
        used.add(a);
        used.add(b);
      }
      const p = point(a),
        q = point(b);
      if (p.x === q.x && p.y === q.y) continue;
      ctx.strokeStyle = cross ? "#985ad1" : "#287ada";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
  }, [pairs, layers, detailed, overview, width, height]);
  const active = source
    ? links
        .filter((l) => !dest || l.t === dest)
        .map((l) => ({ a: source, b: l.t, names: l.names, cross: l.cross }))
    : overview
      ? []
      : pairs;
  function fit() {
    requestAnimationFrame(() =>
      flow.fitBounds(
        { x: -12, y: -12, width: width + 24, height: height + 24 },
        { padding: 0.04 },
      ),
    );
  }
  useEffect(() => {
    const timer = setTimeout(fit, 80);
    return () => clearTimeout(timer);
  }, [layers]);
  function reset() {
    select(undefined);
    choose(undefined);
    search("");
  }
  function focus(t: TableInfo) {
    if (selecting) {
      toggleTable(t);
      return;
    }
    select(t);
    choose(undefined);
    search("");
    const p = point(t);
    flow.setCenter(p.x, p.y, { zoom: 1 });
  }
  function trace(t: TableInfo) {
    if (!source) return;
    choose(t);
    const a = point(source),
      b = point(t);
    flow.fitBounds(
      {
        x: Math.min(a.x, b.x) - 122,
        y: Math.min(a.y, b.y) - 50,
        width: Math.abs(a.x - b.x) + 244,
        height: Math.abs(a.y - b.y) + 100,
      },
      { padding: 0.1 },
    );
  }
  function toggle(name: string) {
    const next = new Set(closed);
    if (!next.delete(name)) next.add(name);
    fold(next);
  }
  const content = (
    <div
      className={"layer-world " + (dest ? "tracing" : "")}
      style={{ width, height }}
    >
      {overview && (
        <canvas
          ref={canvas}
          style={{ width, height }}
          className="layer-lines"
        />
      )}
      {layers.map((l) => (
        <div
          key={l.name}
          className="layer-boundary"
          style={
            {
              left: l.x,
              top: l.y,
              width: l.width,
              height: l.height,
              "--tint": colors[l.index % colors.length],
            } as CSSProperties
          }
        >
          <button
            className="layer-title nopan nodrag"
            aria-expanded={!l.collapsed}
            onClick={() => toggle(l.name)}
          >
            {l.collapsed ? <ChevronRight /> : <ChevronDown />}
            <Layers3 />
            <strong>{l.name}</strong>
            <span>{l.members.length} tables</span>
            {scope !== "Different layers" && (
              <small>
                {(counts.within.get(l.name) || 0).toLocaleString()} internal
                pairs
              </small>
            )}
          </button>
          {!l.collapsed &&
            l.positions.map(({ t, x, y }) => (
              <button
                key={t.id}
                aria-pressed={selecting ? selected.has(t) : undefined}
                title={
                  qualified(t) +
                  " · " +
                  (counts.totals.get(t) || 0) +
                  " connections"
                }
                className={
                  "layer-table nopan nodrag " +
                  (selected.has(t) ? "marked " : "") +
                  (t === source || t === dest
                    ? "picked"
                    : source
                      ? !neighbors.has(t) || dest
                        ? "dimmed"
                        : "neighbor"
                      : !counts.totals.has(t)
                        ? "dimmed"
                        : "")
                }
                style={{ left: x - l.x, top: y - l.y }}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey) {
                    toggleTable(t);
                    return;
                  }
                  if (source && neighbors.has(t)) trace(t);
                  else focus(t);
                }}
              >
                {selected.has(t) ? (
                  <CheckSquare />
                ) : selecting ? (
                  <Square />
                ) : (
                  <Table2 />
                )}
                <span>{t.tableName}</span>
                <small>{counts.totals.get(t) || 0}</small>
              </button>
            ))}
        </div>
      ))}
      <svg
        width={width}
        height={height}
        className="layer-lines"
        aria-hidden="true"
      >
        {overview &&
          !detailed &&
          [...counts.between.values()].map(({ a, b }) => {
            const l = groups.get(a)!,
              r = groups.get(b)!,
              same = l.x === r.x;
            const start = same
              ? { x: l.x + l.width * 0.5, y: l.y + (l.y < r.y ? l.height : 0) }
              : {
                  x: l.x + (l.x < r.x ? l.width : 0),
                  y: l.y + Math.min(l.height / 2, 165),
                };
            const end = same
              ? { x: r.x + r.width * 0.5, y: r.y + (l.y < r.y ? 0 : r.height) }
              : {
                  x: r.x + (l.x < r.x ? r.width : 0),
                  y: r.y + Math.min(r.height / 2, 165),
                };
            return (
              <g key={JSON.stringify([a, b])}>
                <path
                  d={curve(start, end)}
                  stroke="#9861d7"
                  strokeWidth={5}
                  strokeDasharray="12 9"
                />
              </g>
            );
          })}
        {active.map(({ a, b, cross, names }, i) => {
          const start = point(a),
            end = point(b);
          if (start.x === end.x && start.y === end.y) return null;
          const text =
            names[0] + (names.length > 1 ? " +" + (names.length - 1) : "");
          return (
            <g key={i}>
              <path
                d={curve(start, end)}
                stroke={cross ? "#9351d2" : "#287ada"}
                strokeDasharray="6 4"
                strokeWidth={dest ? 3 : 1.8}
                opacity={active.length > 40 ? 0.36 : 0.95}
              />
              {(active.length <= 6 || dest) && (
                <text
                  x={(start.x + end.x) / 2}
                  y={(start.y + end.y) / 2 - 5}
                  textAnchor="middle"
                  className="edge-name"
                >
                  {text}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
  return (
    <div className="canvas layer-map" ref={root}>
      <div className="heading">
        <div>
          <h1>Schema Visualizer</h1>
          <small>
            {layers.length} layers · {tables.length} tables ·{" "}
            {pairs.length.toLocaleString()} matching pairs
          </small>
        </div>
        <button
          className={selecting ? "active" : ""}
          aria-pressed={selecting}
          onClick={() => {
            reset();
            setSelecting(!selecting);
          }}
        >
          <CheckSquare />
          {selecting ? "Done selecting" : "Select tables"}
        </button>
        <button
          className="primary"
          disabled={(selected.size || available.length) < 2}
          onClick={() => showReport(true)}
        >
          <FileSpreadsheet />
          Column report ({selected.size || available.length})
        </button>
        <Link className="map-action" to="/visualizer?canvas=1">
          Custom canvas
        </Link>
        <button
          aria-label="Fullscreen"
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : root.current?.requestFullscreen()
          }
        >
          <Maximize2 />
        </button>
      </div>
      {(selecting || selected.size > 0 || hidden.size > 0) && (
        <div className="tools selection-tools">
          <strong>{selected.size} selected</strong>
          {selecting && (
            <button
              disabled={!filtered.length}
              onClick={() => mark(new Set([...selected, ...filtered]))}
            >
              {q ? "Select matches" : "Select page"} ({filtered.length})
            </button>
          )}
          {!!selected.size && (
            <>
              <button
                onClick={() =>
                  changeVisibility(new Set([...hidden, ...selected]))
                }
              >
                Hide selected
              </button>
              <button
                onClick={() =>
                  changeVisibility(
                    new Set(d.tables.filter((t) => !selected.has(t))),
                    true,
                  )
                }
              >
                Show only selected
              </button>
              <button onClick={() => mark(new Set())}>Clear selection</button>
            </>
          )}
          {!!hidden.size && (
            <button onClick={() => changeVisibility(new Set())}>
              Restore all ({hidden.size} hidden)
            </button>
          )}
        </div>
      )}
      {report && (
        <ColumnReport
          tables={selected.size ? [...selected] : available}
          fileName={d.fileName}
          close={() => showReport(false)}
        />
      )}
      <div className="tools">
        <div className="scope-switch">
          {modes.map((v) => (
            <button
              key={v}
              aria-pressed={scope === v}
              className={scope === v ? "active" : ""}
              onClick={() => {
                mode(v);
                choose(undefined);
              }}
            >
              {v}
            </button>
          ))}
        </div>
        <Filter
          label="All shared columns"
          values={fields}
          value={field}
          on={(v) => {
            pick(v);
            reset();
            go(0);
            fold(new Set());
          }}
        />
        {overview && (
          <label>
            <input
              type="checkbox"
              checked={drawAll}
              onChange={(e) => draw(e.target.checked)}
            />{" "}
            Draw every pair
          </label>
        )}
        <button onClick={() => fold(new Set())}>Expand all</button>
        <button onClick={() => fold(new Set(groups.keys()))}>
          Collapse all
        </button>
        <button
          onClick={() => {
            reset();
            fit();
          }}
        >
          Fit all
        </button>
        {available.length > 500 && (
          <>
            <button
              disabled={!page}
              onClick={() => {
                go(page - 1);
                reset();
              }}
            >
              Previous
            </button>
            {page + 1} / {Math.ceil(available.length / 500)}
            <button
              disabled={(page + 1) * 500 >= available.length}
              onClick={() => {
                go(page + 1);
                reset();
              }}
            >
              Next
            </button>
          </>
        )}
      </div>
      <div className="layer-body">
        <div className="layer-stage">
          {!tables.length && (
            <div className="empty-layers">
              No visible tables. Restore all or clear the column filter.
            </div>
          )}
          <ReactFlow<Diagram>
            nodes={[
              {
                id: "world",
                type: "layers",
                position: { x: 0, y: 0 },
                data: { content },
                width,
                height,
              },
            ]}
            nodeTypes={nodeTypes}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            minZoom={0.025}
            maxZoom={2.2}
            fitView
            fitViewOptions={{ padding: 0.06 }}
          >
            <Background />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
        <div className="layer-rail">
          <div className="search">
            <Search />
            <input
              value={q}
              aria-label="Find table or layer"
              placeholder="Find table or layer"
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && filtered.length) focus(filtered[0]);
              }}
            />
            {q && (
              <button
                className="plain"
                aria-label="Clear search"
                onClick={() => search("")}
              >
                <X />
              </button>
            )}
          </div>
          {selecting ? (
            <>
              <h2>Choose tables</h2>
              <small>
                Check tables here or click them on the diagram. Hiding changes
                this view only.
              </small>
              <div className="layer-list table-picker">
                {[...Map.groupBy(filtered, (t) => t.schemaName.trim())].map(
                  ([name, ts]) => {
                    const checked = ts.every((t) => selected.has(t));
                    return (
                      <div key={name}>
                        <label className="picker-group">
                          <input
                            type="checkbox"
                            checked={checked}
                            ref={(el) => {
                              if (el)
                                el.indeterminate =
                                  !checked && ts.some((t) => selected.has(t));
                            }}
                            onChange={() => {
                              const next = new Set(selected);
                              for (const t of ts) {
                                if (checked) next.delete(t);
                                else next.add(t);
                              }
                              mark(next);
                            }}
                          />
                          {name} ({ts.length})
                        </label>
                        {ts.map((t) => (
                          <label key={t.id}>
                            <input
                              type="checkbox"
                              aria-label={"Select " + qualified(t)}
                              checked={selected.has(t)}
                              onChange={() => toggleTable(t)}
                            />
                            {t.tableName}
                          </label>
                        ))}
                      </div>
                    );
                  },
                )}
                {!filtered.length && <p>No matching tables.</p>}
              </div>
            </>
          ) : q ? (
            <div className="layer-list">
              {filtered.map((t) => (
                <button key={t.id} onClick={() => focus(t)}>
                  {qualified(t)}
                </button>
              ))}
              {!filtered.length && <p>No matching tables</p>}
            </div>
          ) : source ? (
            <>
              <div className="tools">
                <button
                  onClick={() => {
                    reset();
                    fit();
                  }}
                >
                  ← All layers
                </button>
                <Link to={target(source.id)}>Inspect ↗</Link>
              </div>
              <h2>{qualified(source)}</h2>
              <div className="tools">
                <button onClick={() => toggleTable(source)}>
                  {selected.has(source)
                    ? "Deselect table"
                    : "Select this table"}
                </button>
                <button
                  onClick={() => {
                    const next = new Set(selected);
                    next.delete(source);
                    mark(next);
                    reset();
                    go(0);
                    hide(new Set([...hidden, source]));
                  }}
                >
                  Hide table
                </button>
                {dest && (
                  <button
                    onClick={() => {
                      mark(new Set([source, dest]));
                      showReport(true);
                    }}
                  >
                    Report this pair
                  </button>
                )}
              </div>
              <small>
                {links.length} matching tables · Select a pair to trace it
              </small>
              {dest && (
                <div className="pair-detail">
                  <button
                    className="plain"
                    onClick={() => {
                      choose(undefined);
                      fit();
                    }}
                  >
                    Show all matches
                  </button>
                  <strong>{qualified(dest)}</strong>
                  <div>
                    {links
                      .find((l) => l.t === dest)
                      ?.names.map((n) => (
                        <code key={n}>{n}</code>
                      ))}
                  </div>
                  <button onClick={() => focus(dest)}>
                    Explore this table →
                  </button>
                </div>
              )}
              <div className="layer-list">
                {links.map((l) => (
                  <button
                    key={l.t.id}
                    className={dest === l.t ? "active" : ""}
                    onClick={() => trace(l.t)}
                  >
                    <small>
                      {l.cross ? "Different layer" : "Same layer"} ·{" "}
                      {l.names.length} shared
                    </small>
                    <strong>{qualified(l.t)}</strong>
                    <span>
                      {l.names.slice(0, 3).join(", ")}
                      {l.names.length > 3 ? " +" + (l.names.length - 3) : ""}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2>Layers</h2>
              <small>
                {overview && !detailed
                  ? "Overview shows sample internal links and totals between layers. Select a table to trace all its matches."
                  : "Select a table to see shared column names."}
              </small>
              <div className="layer-list">
                {layers.map((l) => (
                  <details key={l.name}>
                    <summary>
                      <i
                        style={{ background: colors[l.index % colors.length] }}
                      />
                      {l.name} · {l.members.length}
                    </summary>
                    <button
                      className="map-action"
                      onClick={() =>
                        flow.fitBounds(
                          { x: l.x, y: l.y, width: l.width, height: l.height },
                          { padding: 0.05 },
                        )
                      }
                    >
                      Zoom to layer
                    </button>
                    {l.members.map((t) => (
                      <button key={t.id} onClick={() => focus(t)}>
                        {t.tableName}
                        <small>{counts.totals.get(t) || 0} matches</small>
                      </button>
                    ))}
                  </details>
                ))}
                {counts.between.size > 0 && (
                  <>
                    <h2>Between layers</h2>
                    {[...counts.between.values()]
                      .sort((a, b) => b.n - a.n)
                      .map(({ a, b, n }) => (
                        <div
                          className="layer-total"
                          key={JSON.stringify([a, b])}
                        >
                          <span>
                            {a} ↔ {b}
                          </span>
                          <strong>{n.toLocaleString()}</strong>
                        </div>
                      ))}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      <small className="layer-key">
        <b>┄ Same layer</b> <b>┄ Different layers</b> Shared attribute (not a
        verified relationship)
      </small>
    </div>
  );
}
