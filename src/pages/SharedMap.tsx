import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Network, Table2, ArrowUpRight, Search, Layers3 } from "lucide-react";
import { model, NA, target, uniq } from "../services/selectors";
import { qualified } from "../services/metadataProcessor";
import type { ImportResult } from "../types";
import { Filter, Exports } from "../components/Grid";
import "../styles/connections.css";

export function SharedMap({ d, column }: { d: ImportResult; column: string }) {
  const m = model(d),
    nav = useNavigate();
  const [query, search] = useState(""),
    [schema, filter] = useState(""),
    [page, go] = useState(0);
  const choices = useMemo(
    () =>
      [...m.groups]
        .filter(([, g]) => g.some((x) => x.t !== g[0].t))
        .map(([name]) => name),
    [m],
  );
  const matches = useMemo(
    () =>
      [...Map.groupBy(m.groups.get(column) ?? [], (x) => x.t.id).values()]
        .map((group) => ({
          table: group[0].t,
          types: uniq(group.map((x) => x.c.dataType || NA)),
        }))
        .sort((a, b) => qualified(a.table).localeCompare(qualified(b.table))),
    [m, column],
  );
  const schemas = uniq(matches.map((x) => x.table.schemaName.trim()));
  const types = uniq(matches.flatMap((x) => x.types));
  const list = matches.filter(
    ({ table }) =>
      (!schema || table.schemaName.trim() === schema) &&
      qualified(table).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const size = 150,
    visible = list.slice(page * size, (page + 1) * size);
  const palette = ["#3464dc", "#098378", "#a65815", "#8e51bd", "#bd4466"];
  return (
    <div className="connections">
      <div className="heading">
        <div>
          <Link to="/columns?shared=yes">← Shared columns</Link>
          <h1>Visual connections</h1>
        </div>
        <Link to="/visualizer">Open canvas</Link>
        <Exports
          name="connections"
          rows={list.map(({ table, types }) => ({
            Schema: table.schemaName,
            Table: table.tableName,
            Column: column,
            Type: types.join(" / "),
          }))}
          formats={["csv"]}
        />
      </div>
      <div className="tools">
        <Filter
          label="Shared column"
          values={choices}
          value={column}
          on={(v) =>
            nav(
              v
                ? "/visualizer?" + new URLSearchParams({ column: v })
                : "/columns?shared=yes",
            )
          }
        />
        <div className="search">
          <Search />
          <input
            aria-label="Search matching tables"
            placeholder="Find a table or schema"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              go(0);
            }}
          />
        </div>
        <Filter
          label="All schemas"
          values={schemas}
          value={schema}
          on={(v) => {
            filter(v);
            go(0);
          }}
        />
        <span>
          {list.length === matches.length
            ? matches.length
            : list.length + " of " + matches.length}{" "}
          tables
        </span>
        {list.length > size && (
          <>
            <button disabled={!page} onClick={() => go(page - 1)}>
              Previous
            </button>
            {page + 1} / {Math.ceil(list.length / size)}
            <button
              disabled={(page + 1) * size >= list.length}
              onClick={() => go(page + 1)}
            >
              Next
            </button>
          </>
        )}
      </div>
      <div className="connection-board">
        <div className="connection-summary">
          <div className="map-hub">
            <Network />
            <strong>{column}</strong>
          </div>
          <div className="row">
            <Layers3 />
            {schemas.length} {schemas.length === 1 ? "schema" : "schemas"} ·{" "}
            {types.includes(NA)
              ? "Type information incomplete"
              : types.length === 1
                ? "Consistent type"
                : "Different types"}
          </div>
          <small>Shared attribute (not a verified relationship)</small>
        </div>
        <div className="branches" key={query + schema + page}>
          {!visible.length ? (
            <p>No matching tables found.</p>
          ) : (
            visible.map(({ table, types }) => (
              <div className="arm" key={table.id}>
                <Link
                  className="layer-card"
                  to={target(table.id, column)}
                  title={qualified(table) + " · " + column}
                >
                  <div className="row">
                    <Table2
                      style={{
                        color:
                          palette[
                            schemas.indexOf(table.schemaName.trim()) %
                              palette.length
                          ],
                      }}
                    />
                    <small>{table.schemaName}</small>
                    <ArrowUpRight />
                  </div>
                  <strong>{table.tableName}</strong>
                  <div className="row">
                    <code>{column}</code>
                    <small>{types.join(" / ")}</small>
                  </div>
                </Link>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
