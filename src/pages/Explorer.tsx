import { useState, useEffect, useRef, useMemo } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useSearchParams } from "react-router-dom";
import {
  Layers3,
  Table2,
  MapPin,
  Columns3,
  Shapes,
  Database,
  X,
} from "lucide-react";
import { set, useApp, persist } from "../stores/app";
import { count, qualified } from "../services/metadataProcessor";
import { model } from "../services/selectors";
import type { ImportResult } from "../types";
import { useDelay } from "./Layout";
import { Inspector } from "./Inspector";
type Item = {
  key: string;
  label: string;
  level: number;
  id?: string;
  column?: string;
  note: string;
  spatial?: boolean;
  parent?: string;
};
function Tree({
  d,
  open,
}: {
  d: ImportResult;
  open: (id: string, column?: string) => void;
}) {
  const m = model(d),
    [text, search] = useState(""),
    q = useDelay(text).toLowerCase(),
    [expanded, show] = useState(new Set<string>()),
    [index, focus] = useState(0),
    ref = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    active = useApp((s) => s.active);
  const all = useMemo(
    () =>
      [...m.schemas.keys()]
        .map((s) => "s" + s)
        .concat(d.tables.map((t) => "t" + t.id)),
    [m, d],
  );
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "/" && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    focus(0);
    show(
      new Set(
        q ? all : active ? ["s" + m.byId.get(active)?.schemaName.trim()] : [],
      ),
    );
  }, [q, all, m]);
  const items = useMemo(() => {
    const out: Item[] = [];
    for (const [s, tables] of m.schemas) {
      const schema = "s" + s,
        match = (v: string) => v.toLowerCase().includes(q);
      const members = match(s)
        ? tables
        : tables.filter(
            (t) => match(t.tableName) || t.columns.some((c) => match(c.name)),
          );
      if (!members.length) continue;
      out.push({
        label: s,
        key: schema,
        level: 0,
        note: String(tables.length),
      });
      if (expanded.has(schema))
        for (const t of members) {
          const key = "t" + t.id;
          out.push({
            label: t.tableName,
            key,
            id: t.id,
            level: 1,
            parent: schema,
            note: count(t) + " cols",
            spatial: t.isSpatial,
          });
          if (expanded.has(key))
            t.columns.forEach((c, i) => {
              if (match(s) || match(t.tableName) || match(c.name))
                out.push({
                  label: c.name,
                  key: key + "#" + i,
                  id: t.id,
                  column: c.name,
                  level: 2,
                  parent: key,
                  spatial: c.isGeometry,
                  note: c.dataType || "Not available",
                });
            });
        }
    }
    return out;
  }, [m, q, expanded]);
  const v = useVirtualizer({
    count: items.length,
    getScrollElement: () => ref.current,
    estimateSize: () => 33,
    overscan: 8,
  });
  function toggle(k: string) {
    const next = new Set(expanded);
    if (!next.delete(k)) next.add(k);
    show(next);
  }
  function select(item: Item) {
    if (item.id) open(item.id, item.column);
    else toggle(item.key);
  }
  return (
    <div className="tree">
      <h2>
        <Database />
        {d.fileName}
      </h2>
      <input
        ref={input}
        placeholder="Search tree  /"
        value={text}
        onChange={(e) => search(e.target.value)}
      />
      <div className="tools">
        <button onClick={() => show(new Set(all))}>Expand all</button>
        <button onClick={() => show(new Set())}>Collapse all</button>
      </div>
      <div
        role="tree"
        tabIndex={0}
        aria-label="Schemas"
        ref={ref}
        style={{ overflow: "auto", flex: 1 }}
        onKeyDown={(e) => {
          const item = items[index];
          if (!item) return;
          let n = index;
          if (e.key === "ArrowDown") n++;
          else if (e.key === "ArrowUp") n--;
          else if (e.key === "Enter") select(item);
          else if (e.key === "ArrowRight") {
            if (item.level < 2 && !expanded.has(item.key)) toggle(item.key);
            else n++;
          } else if (e.key === "ArrowLeft") {
            if (expanded.has(item.key)) toggle(item.key);
            else if (item.parent)
              n = items.findIndex((x) => x.key === item.parent);
          } else return;
          e.preventDefault();
          n = Math.max(0, Math.min(n, items.length - 1));
          focus(n);
          v.scrollToIndex(n);
        }}
      >
        <div style={{ height: v.getTotalSize(), position: "relative" }}>
          {v.getVirtualItems().map((r) => {
            const it = items[r.index],
              Icon =
                it.level === 0
                  ? Layers3
                  : it.level === 1
                    ? it.spatial
                      ? MapPin
                      : Table2
                    : it.spatial
                      ? Shapes
                      : Columns3,
              i = it.label.toLowerCase().indexOf(q);
            return (
              <div
                role="treeitem"
                aria-level={it.level + 1}
                aria-expanded={it.level < 2 ? expanded.has(it.key) : undefined}
                key={r.key}
                className={
                  "branch " +
                  (index === r.index ? "cursor " : "") +
                  (it.id === active && it.level === 1 ? "active" : "")
                }
                style={{ top: r.start, paddingLeft: it.level * 16 }}
                onClick={() => {
                  focus(r.index);
                  ref.current?.focus();
                  select(it);
                }}
              >
                {it.level < 2 && (
                  <button
                    tabIndex={-1}
                    className="plain"
                    aria-label={"Toggle " + it.label}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(it.key);
                    }}
                  >
                    {expanded.has(it.key) ? "▾" : "▸"}
                  </button>
                )}
                <Icon />
                <span title={it.label}>
                  {q && i >= 0 ? (
                    <>
                      {it.label.slice(0, i)}
                      <mark>{it.label.slice(i, i + q.length)}</mark>
                      {it.label.slice(i + q.length)}
                    </>
                  ) : (
                    it.label
                  )}
                </span>
                <small>{it.note}</small>
              </div>
            );
          })}
          {!items.length && <p>No matches</p>}
        </div>
      </div>
    </div>
  );
}
export function Explorer({ d }: { d: ImportResult }) {
  const { tabs, active, column, panel } = useApp(),
    [params, change] = useSearchParams(),
    m = model(d);
  const [narrow, resize] = useState(innerWidth < 900),
    [browse, tree] = useState(!active);
  useEffect(() => {
    const update = () => resize(innerWidth < 900);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const id = params.get("id"),
    col = params.get("column") || "";
  useEffect(() => {
    if (id && m.byId.has(id)) {
      set((s) => ({
        tabs: [...new Set([...s.tabs, id])],
        active: id,
        column: col,
      }));
      tree(false);
    }
  }, [id, col, m]);
  function open(id: string, column = "") {
    change({ id, column });
    tree(false);
  }
  const t = m.byId.get(active);
  const left = <Tree d={d} open={open} />;
  const right = (
    <div className="inspect">
      <div className="tools">
        {tabs.map((k) => (
          <div className="row" key={k}>
            <button
              className={active === k ? "active" : ""}
              onClick={() => open(k)}
            >
              {qualified(m.byId.get(k)!)}
            </button>
            <button
              aria-label={"Close " + k}
              className="plain"
              onClick={() => {
                const next = tabs.filter((x) => x !== k);
                set({ tabs: next });
                if (active === k) {
                  set({ active: "", column: "" });
                  if (next.length) open(next.at(-1)!);
                  else {
                    change({});
                    tree(true);
                  }
                }
              }}
            >
              <X />
            </button>
          </div>
        ))}
      </div>
      {t ? (
        <Inspector key={active + column} d={d} t={t} column={column} />
      ) : (
        <section>
          <h2>Select a table</h2>
          <p>Expand a schema to inspect its tables and columns.</p>
        </section>
      )}
    </div>
  );
  return narrow ? (
    <>
      <button onClick={() => tree(!browse)}>
        {browse ? "Inspector" : "Browse schemas"}
      </button>
      {browse ? left : right}
    </>
  ) : (
    <Group
      orientation="horizontal"
      onLayoutChanged={(layout) => {
        if (layout.tree) {
          set({ panel: layout.tree });
          persist({ panel: layout.tree });
        }
      }}
    >
      <Panel id="tree" defaultSize={panel + "%"} minSize="18%">
        {left}
      </Panel>
      <Separator className="split" />
      <Panel id="detail" minSize="35%">
        {right}
      </Panel>
    </Group>
  );
}
