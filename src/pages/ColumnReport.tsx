import { useEffect, useMemo, useRef, useState } from "react";
import { X, Download, ChevronRight } from "lucide-react";
import type { TableInfo } from "../types";
import { columnReport, reportRows } from "../services/columnReport";
import { qualified } from "../services/metadataProcessor";
import { download, reportWorkbook } from "../services/export";

export function ColumnReport({
  tables,
  fileName,
  close,
}: {
  tables: TableInfo[];
  fileName: string;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, search] = useState(""),
    [mode, filter] = useState("All matches"),
    [page, go] = useState(0),
    [expanded, expand] = useState(-1);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const result = useMemo(() => columnReport(tables), [tables]);
  const matches = useMemo(
    () =>
      result.groups.filter((g) => {
        const key = q.trim().toLowerCase();
        if (
          key &&
          !g.items.some((e) =>
            [e.name, e.type, qualified(e.table), e.target].some((v) =>
              v?.toLowerCase().includes(key),
            ),
          )
        )
          return false;
        if (mode === "All matches") return true;
        if (mode === "In every table")
          return g.kind === "Exact name" && g.count === tables.length;
        if (mode === "Different types")
          return g.kind === "Exact name" && g.status === mode;
        return mode === g.kind;
      }),
    [result, mode, q, tables.length],
  );
  function reset() {
    go(0);
    expand(-1);
  }
  const options: [string, number][] = [
    ["All matches", result.groups.length],
    ["Exact name", result.shared],
    ["In every table", result.common],
    ["Different types", result.conflicts],
    ["Similar spelling", result.similar],
    ["Foreign key", result.references],
  ];
  return (
    <dialog
      ref={ref}
      className="column-report"
      aria-labelledby="report-heading"
      onCancel={close}
    >
      <div className="heading">
        <div>
          <h1 id="report-heading">Shared column report</h1>
          <small>
            {fileName} · {tables.length} tables ·{" "}
            {new Set(tables.map((t) => t.schemaName.trim())).size} layers
          </small>
        </div>
        {["xlsx", "csv"].map((f) => (
          <button
            disabled={!matches.length}
            key={f}
            className={f === "xlsx" ? "primary" : ""}
            onClick={() =>
              f === "xlsx"
                ? reportWorkbook(matches, tables, fileName, mode, q)
                : download(
                    reportRows(matches, tables.length),
                    "shared-columns",
                    f,
                  )
            }
          >
            <Download />
            {f.toUpperCase()}
          </button>
        ))}
        <button aria-label="Close report" onClick={close}>
          <X />
        </button>
      </div>
      <details>
        <summary>Included tables ({tables.length})</summary>
        <div className="included">
          {tables.map((t) => (
            <code key={t.id}>{qualified(t)}</code>
          ))}
        </div>
      </details>
      <p>
        Names are compared across all columns of the included tables. Similar
        spelling ignores case, spaces, hyphens and underscores. Only explicit
        foreign keys verify a reference.
      </p>
      <div className="tools">
        {options.map(([name, n]) => (
          <button
            key={name}
            aria-pressed={mode === name}
            className={mode === name ? "active" : ""}
            onClick={() => {
              filter(name);
              reset();
            }}
          >
            {name} ({n})
          </button>
        ))}
      </div>
      <div className="tools">
        <input
          type="search"
          value={q}
          placeholder="Find column, table or type"
          onChange={(e) => {
            search(e.target.value);
            reset();
          }}
        />
        <strong>{matches.length} matches</strong>
        <small>
          Expand a row for table details. Exports include all filtered matches.
        </small>
      </div>
      {!matches.length ? (
        <p>No matching columns or references for this selection.</p>
      ) : (
        <div className="report-scroll" key={page + mode + q}>
          <table>
            <thead>
              <tr>
                {[
                  "Column names",
                  "Match",
                  "Tables",
                  "Data types",
                  "Comparison",
                ].map((v) => (
                  <th key={v}>{v}</th>
                ))}
              </tr>
            </thead>
            {matches.slice(page * 30, page * 30 + 30).map((g, i) => (
              <tbody key={i}>
                <tr
                  className="report-item"
                  onClick={() => expand(expanded === i ? -1 : i)}
                >
                  <td>
                    <button className="plain" aria-expanded={expanded === i}>
                      <ChevronRight />
                      {g.names.join(" / ")}
                    </button>
                  </td>
                  <td>{g.kind}</td>
                  <td>
                    {g.kind === "Foreign key"
                      ? "Source → target"
                      : g.count + " / " + tables.length}
                  </td>
                  <td>{g.types.join(", ") || "Not available"}</td>
                  <td>
                    {g.kind === "Foreign key"
                      ? "From metadata"
                      : g.status === "Different types"
                        ? "⚠ Different types"
                        : g.status}
                  </td>
                </tr>
                {expanded === i && (
                  <tr>
                    <td colSpan={5}>
                      <div className="report-details">
                        {g.items.map((e, j) => (
                          <div key={j}>
                            <strong>{qualified(e.table)}</strong>
                            <code>{e.name}</code>
                            <span>{e.type || "Not available"}</span>
                            {g.kind === "Foreign key" && (
                              <span>→ {e.target}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            ))}
          </table>
        </div>
      )}
      {matches.length > 30 && (
        <div className="tools">
          <button
            disabled={!page}
            onClick={() => {
              go(page - 1);
              expand(-1);
            }}
          >
            Previous
          </button>
          Page {page + 1} of {Math.ceil(matches.length / 30)}
          <button
            disabled={(page + 1) * 30 >= matches.length}
            onClick={() => {
              go(page + 1);
              expand(-1);
            }}
          >
            Next
          </button>
        </div>
      )}
    </dialog>
  );
}
