import { useState } from "react";
import { Columns } from "./Catalog";
import { CopyText } from "../components/Grid";
import type { ImportResult, TableInfo } from "../types";
import { record, NA } from "../services/selectors";
import {
  qualified,
  str,
  group,
  decode,
  bases,
} from "../services/metadataProcessor";
import { download } from "../services/export";
function Viewer({ value, level = 0 }: { value: unknown; level?: number }) {
  return value && typeof value === "object" && !(value instanceof Date) ? (
    <details open={level < 1}>
      <summary>
        {Array.isArray(value) ? "Array" : "Object"} ·{" "}
        {Object.keys(value).length}
      </summary>
      {Object.entries(value).map(([k, v]) => (
        <div key={k} style={{ paddingLeft: 14 }}>
          <b style={{ color: "var(--blue)" }}>{k}</b>{" "}
          <Viewer value={v} level={level + 1} />
        </div>
      ))}
    </details>
  ) : (
    <span style={{ color: "var(--good)" }}>{JSON.stringify(value)}</span>
  );
}
function Raw({ t }: { t: TableInfo }) {
  const [formatted, format] = useState(true);
  return (
    <section className="raw">
      <div className="tools">
        <button onClick={() => format(!formatted)}>
          {formatted ? "Raw text" : "Formatted"}
        </button>
        {[true, false].map((v) => (
          <button
            key={String(v)}
            onClick={(e) =>
              e.currentTarget
                .closest("section")!
                .querySelectorAll("details")
                .forEach((x) => (x.open = v))
            }
          >
            {v ? "Expand" : "Collapse"} all
          </button>
        ))}
        <CopyText value={JSON.stringify(t.rawRows, null, 2)} />
        <button onClick={() => download(t.rawRows, "raw", "json")}>
          Download JSON
        </button>
      </div>
      {t.rawRows.map((r, i) => {
        const text = t.rawColumnDetails[i],
          error = t.warnings.find(
            (x) => x.rowIndex === r.rowIndex && x.code === "JSON_PARSE_FAILED",
          );
        return (
          <details open key={i}>
            <summary>
              {r.sheetName} · Row {r.rowIndex}
            </summary>
            {error && <p role="alert">{error.message}</p>}
            <h2>Original row</h2>
            {formatted ? (
              <Viewer value={r.cells} />
            ) : (
              <pre>{JSON.stringify(r.cells)}</pre>
            )}
            <h2>
              Original column_details <CopyText value={text} />
            </h2>
            <pre>{text || NA}</pre>
            {formatted && !error && <Viewer value={decode(text)} />}
          </details>
        );
      })}
    </section>
  );
}
function Spatial({ t }: { t: TableInfo }) {
  const crs: Record<string, string> = {
    "4326": "WGS 84",
    "3857": "WGS 84 / Pseudo-Mercator",
    "4269": "NAD83",
  };
  return !t.isSpatial ? (
    <section>
      No spatial column or geometry type was supplied for this table.
    </section>
  ) : (
    <section>
      {t.geometries.map((g, i) => (
        <div key={i}>
          <h2>{g.columnName || NA}</h2>
          <p>
            {g.original || NA} · SRID {g.srid ?? NA} ·{" "}
            {crs[String(g.srid)] || "CRS name not identified"}
          </p>
          {t.columns
            .filter((c) => c.name === g.columnName)
            .map((c, j) => (
              <Viewer key={j} value={c.properties} />
            ))}
        </div>
      ))}
      <div className="cards">
        {bases.slice(0, 6).map((b, i) => (
          <div
            className={
              "box " +
              (t.geometries.some((g) => group(g.original) === b)
                ? "active"
                : "")
            }
            key={b}
          >
            <svg
              width="110"
              height="70"
              viewBox="0 0 110 70"
              stroke="currentColor"
              strokeWidth="2"
            >
              {i < 2 ? (
                [
                  [35, 30],
                  [60, 46],
                  [80, 16],
                ]
                  .slice(0, i ? 3 : 1)
                  .map(([x, y]) => (
                    <circle key={x} cx={x} cy={y} r="4" fill="currentColor" />
                  ))
              ) : i < 4 ? (
                <path
                  fill="none"
                  d={
                    "M8 35 L34 8 60 27 98 10" +
                    (i === 3 ? " M8 55 L45 39 75 52 104 40" : "")
                  }
                />
              ) : (
                <path
                  fill="currentColor"
                  fillOpacity=".2"
                  d={
                    "M8 29 L30 7 55 16 47 48 13 43 Z" +
                    (i === 5 ? " M68 40 L87 20 103 52 75 62 Z" : "")
                  }
                />
              )}
            </svg>
            {b}
          </div>
        ))}
      </div>
      <p>Illustration of the geometry type. Not actual data.</p>
    </section>
  );
}
export function Inspector({
  t,
  d,
  column,
}: {
  t: TableInfo;
  d: ImportResult;
  column: string;
}) {
  const [tab, choose] = useState(column ? "Columns" : "Overview");
  return (
    <>
      <div className="row">
        <h1>{qualified(t)}</h1>
        <CopyText value={qualified(t)} />
        <CopyText value={t.tableName} />
      </div>
      <div className="tools">
        {["Overview", "Columns", "Spatial", "Raw Metadata"].map((v) => (
          <button
            key={v}
            className={tab === v ? "active" : ""}
            onClick={() => choose(v)}
          >
            {v}
          </button>
        ))}
      </div>
      {tab === "Columns" ? (
        <Columns d={d} table={t} highlight={column} />
      ) : tab === "Spatial" ? (
        <Spatial t={t} />
      ) : tab === "Raw Metadata" ? (
        <Raw t={t} />
      ) : (
        <section>
          {Object.entries(record(t)).map(([k, v]) => (
            <div key={k} className="fieldrow">
              <strong>{k}</strong>
              {str(v) || NA}
            </div>
          ))}
          {t.rawRows.map((r) => (
            <div key={r.rowIndex}>
              <p>
                {r.sheetName} · Row {r.rowIndex}
              </p>
              {Object.entries(r.cells)
                .filter(([k]) => !Object.values(d.headerMapping).includes(k))
                .map(([k, v]) => (
                  <div key={k}>
                    {k} · {str(v) || NA}
                  </div>
                ))}
            </div>
          ))}
          {t.warnings.map((w, i) => (
            <p className="warn" key={i}>
              {w.message}
            </p>
          ))}
        </section>
      )}
    </>
  );
}
