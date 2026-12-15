import { useMemo, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import type { ImportResult, TableInfo } from "../types";
import {
  model,
  types,
  codes,
  record,
  columnRecord,
  geo,
  complete,
  target,
  NA,
  uniq,
} from "../services/selectors";
import { count, qualified } from "../services/metadataProcessor";
import { Exports, Filter, Grid } from "../components/Grid";
import { set, useApp } from "../stores/app";
import { useDelay } from "./Layout";
function useFilters() {
  const [p, change] = useSearchParams();
  const get = (k: string) => p.get(k) || "";
  function update(k: string, v: string) {
    const params = new URLSearchParams(p);
    if (v) params.set(k, v);
    else params.delete(k);
    change(params, { replace: true });
  }
  const filter = (k: string, label: string, values: string[]) => (
    <Filter
      label={label}
      values={values}
      value={get(k)}
      on={(v) => update(k, v)}
    />
  );
  const chips = p.size > 0 && (
    <div className="tools">
      {[...p].map(([k, v]) => (
        <button key={k} onClick={() => update(k, "")}>
          {k} · {v} ×
        </button>
      ))}
      <button onClick={() => change({})}>Clear all</button>
    </div>
  );
  return { get, filter, chips, update, key: p.toString() };
}
export function Catalog({ d }: { d: ImportResult }) {
  const { get, filter, chips, update, key } = useFilters(),
    m = model(d),
    nav = useNavigate(),
    selected = useApp((s) => s.selected);
  const [cards, view] = useState(false),
    q = useDelay(get("search"));
  const list = useMemo(() => {
    const hits = q ? new Set(m.search.search(q).map((x) => x.item.id)) : null;
    return d.tables.filter(
      (t) =>
        (!hits || hits.has(t.id)) &&
        (!get("schema") || t.schemaName.trim() === get("schema")) &&
        (!get("geometryType") || types(t).includes(get("geometryType"))) &&
        (!get("SRID") || codes(t).includes(get("SRID"))) &&
        (!get("spatial") || t.isSpatial === (get("spatial") === "Spatial")) &&
        count(t) >= Number(get("min")) &&
        (!get("max") || count(t) <= +get("max")) &&
        (!get("id") || t.id === get("id")) &&
        (!get("complete") || complete(t)) &&
        (!get("issues") || t.warnings.length) &&
        (!get("hasSRID") || codes(t).length) &&
        (!get("hasGeometry") || geo(t).length) &&
        (!get("date") ||
          [t.createdAt, t.updatedAt].some((x) => x?.startsWith(get("date")))),
    );
  }, [d, key, q, m]);
  const rows = useMemo(() => list.map(record), [list]);
  function checkbox(t: TableInfo) {
    return (
      <input
        type="checkbox"
        aria-label={"Select " + qualified(t)}
        checked={selected.includes(t.id)}
        onChange={() =>
          set({
            selected: selected.includes(t.id)
              ? selected.filter((x) => x !== t.id)
              : [...selected, t.id],
          })
        }
      />
    );
  }
  return (
    <>
      <div className="heading">
        <h1>Table Catalog</h1>
        <Link to="/compare">Table comparison</Link>
        <button onClick={() => view(!cards)}>
          {cards ? "List view" : "Card view"}
        </button>
        <Exports rows={rows} name="catalog" formats={["csv", "xlsx"]} />
      </div>
      <div className="tools">
        <input
          placeholder="Search tables and columns"
          value={get("search")}
          onChange={(e) => update("search", e.target.value)}
        />
        {filter("schema", "Schema", [...m.schemas.keys()])}
        {filter("geometryType", "Geometry type", d.tables.flatMap(types))}
        {filter("SRID", "SRID", d.tables.flatMap(codes))}
        {filter("spatial", "Spatial status", ["Spatial", "Non-spatial"])}
        {["min", "max"].map((k) => (
          <input
            type="number"
            min={0}
            style={{ width: 124 }}
            key={k}
            placeholder={k + " columns"}
            value={get(k)}
            onChange={(e) => update(k, e.target.value)}
          />
        ))}
      </div>
      {chips}
      {!!selected.length && (
        <div className="tools">
          {selected.length} selected{" "}
          <button
            disabled={selected.length < 2 || selected.length > 6}
            onClick={() => nav("/compare")}
          >
            Compare
          </button>
          <Link to="/visualizer?add=1">Add to canvas</Link>{" "}
          <button onClick={() => set({ selected: [] })}>Clear selection</button>
        </div>
      )}
      <Grid
        rows={rows}
        paginate
        select={(i) => checkbox(list[i])}
        open={(i) => nav(target(list[i].id))}
        card={
          cards
            ? (i) => {
                const t = list[i];
                return (
                  <>
                    <h2>
                      {checkbox(t)} {t.tableName}
                    </h2>
                    <small>
                      {t.schemaName} · {count(t)} columns
                    </small>
                    <p>
                      {geo(t).join(", ") || NA} · SRID{" "}
                      {codes(t).join(", ") || NA}
                    </p>
                    {t.columns.slice(0, 6).map((c, j) => (
                      <code key={j}>{c.name}</code>
                    ))}
                    {t.columns.length > 6 &&
                      " +" + (t.columns.length - 6) + " more"}
                    <p>
                      <Link to={target(t.id)}>Inspect →</Link>
                    </p>
                  </>
                );
              }
            : undefined
        }
      />
    </>
  );
}
export function Columns({
  d,
  table,
  highlight,
}: {
  d: ImportResult;
  table?: TableInfo;
  highlight?: string;
}) {
  const { get, filter, chips, update, key } = useFilters(),
    m = model(d),
    nav = useNavigate(),
    [local, change] = useState(""),
    [kind, choose] = useState(""),
    [group, groupBy] = useState(""),
    shared = !table && get("shared") === "yes";
  const discover = (v: boolean) => update("shared", v ? "yes" : "");
  const search = table ? local : get("search"),
    q = useDelay(search),
    type = table ? kind : get("type");
  const all = useMemo(
    () => (table ? table.columns.map((c) => ({ t: table, c })) : m.columns),
    [m, table],
  );
  const list = useMemo(
    () =>
      all.filter(({ c, t }) => {
        const norm = (s: string) =>
            !table && get("case") ? s : s.toLowerCase(),
          v = norm(c.name),
          term = norm(q);
        return (
          (!q ||
            (!table && get("mode") === "Exact"
              ? v === term
              : !table && get("mode") === "Starts with"
                ? v.startsWith(term)
                : v.includes(term))) &&
          (!type || (c.dataType || NA) === type) &&
          (table ||
            ((!get("schema") || t.schemaName.trim() === get("schema")) &&
              (!get("table") || t.id === get("table")) &&
              (!get("geometry") || c.isGeometry) &&
              (!get("other") ||
                !get("other")
                  .split("|")
                  .includes(c.dataType || NA))))
        );
      }),
    [all, q, key, type, table],
  );
  const rows = useMemo(
    () => list.map(({ t, c }) => columnRecord(t, c)),
    [list],
  );
  const common = useMemo(
    () =>
      shared
        ? [...Map.groupBy(list, (x) => x.c.name)]
            .map(([Column, g]) => ({
              Column,
              Tables: new Set(g.map((x) => x.t.id)).size,
              Consistency: g.some((x) => !x.c.dataType)
                ? "Unknown"
                : new Set(g.map((x) => x.c.dataType)).size === 1
                  ? "Consistent"
                  : "Different types",
            }))
            .filter((x) => x.Tables > 1)
        : [],
    [shared, list],
  );
  return (
    <>
      <div className="heading">
        {table ? <h2>Data dictionary</h2> : <h1>Column Explorer</h1>}
        <Exports
          rows={shared ? common : rows}
          name="columns"
          formats={table ? undefined : ["csv"]}
        />
      </div>
      <div className="tools">
        <input
          placeholder="Search column names"
          value={search}
          onChange={(e) =>
            table ? change(e.target.value) : update("search", e.target.value)
          }
        />
        <Filter
          label="Data type"
          values={uniq(all.map((x) => x.c.dataType || NA))}
          value={type}
          on={(v) => (table ? choose(v) : update("type", v))}
        />
        {!table && (
          <>
            {filter("mode", "Contains", ["Exact", "Starts with"])}
            {filter("schema", "Schema", [...m.schemas.keys()])}
            {filter(
              "table",
              "Table",
              d.tables.map((t) => t.id),
            )}
            {["case", "geometry"].map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={!!get(k)}
                  onChange={(e) => update(k, e.target.checked ? "yes" : "")}
                />{" "}
                {k === "case" ? "Case sensitive" : "Geometry only"}
              </label>
            ))}
            <Filter
              label="Group by"
              values={["Column", "Type"]}
              value={group}
              on={(v) => {
                groupBy(v);
                discover(false);
              }}
            />
            <button onClick={() => discover(!shared)}>
              {shared ? "All columns" : "Shared columns"}
            </button>
          </>
        )}
      </div>
      {!table && chips}
      {table && (
        <small>
          Ordinal shows the original column position, starting at 1.
        </small>
      )}
      {shared ? (
        <Grid
          rows={common}
          actionWidth={140}
          select={(i) => (
            <Link
              className="map-action"
              to={
                "/visualizer?" +
                new URLSearchParams({ column: common[i].Column })
              }
              title="Map all tables with this column across every schema"
            >
              Visualize →
            </Link>
          )}
          open={(i) => {
            change("");
            discover(false);
            const p = new URLSearchParams({
              search: common[i].Column,
              mode: "Exact",
              case: "yes",
            });
            nav("/columns?" + p);
          }}
        />
      ) : (
        <Grid
          rows={rows}
          groupBy={group}
          highlight={highlight}
          detail={
            table
              ? (i) => JSON.stringify(list[i].c.properties, null, 2)
              : undefined
          }
          open={
            table ? undefined : (i) => nav(target(list[i].t.id, list[i].c.name))
          }
        />
      )}
    </>
  );
}
