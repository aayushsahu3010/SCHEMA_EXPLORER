import { useState } from "react";
import { Link } from "react-router-dom";
import { set, useApp } from "../stores/app";
import { record, NA, uniq } from "../services/selectors";
import { qualified, str } from "../services/metadataProcessor";
import type { ImportResult } from "../types";
import { Exports } from "../components/Grid";
export function Compare({ d }: { d: ImportResult }) {
  const ids = useApp((s) => s.selected),
    ts = d.tables.filter((t) => ids.includes(t.id)),
    [mode, filter] = useState("All");
  const names = uniq(ts.flatMap((t) => t.columns.map((c) => c.name)));
  const rows = names
    .map((name) => {
      const cells = ts.map((t) =>
        uniq(
          t.columns.filter((c) => c.name === name).map((c) => c.dataType || NA),
        ).join(" / "),
      );
      const common = cells.every(Boolean),
        different = new Set(cells.filter(Boolean)).size > 1;
      return {
        name,
        cells: cells.map((x) => (x ? "✓ " + x : "— Absent")),
        common,
        different,
        status:
          (common
            ? "Common"
            : cells.filter(Boolean).length === 1
              ? "Unique"
              : "Partial") + (different ? " · ⚠ Type difference" : ""),
      };
    })
    .filter(
      (r) =>
        mode === "All" ||
        (mode === "Common only" ? r.common : !r.common || r.different),
    );
  const props = ts.map((t) => ({
    ...record(t),
    ...Object.fromEntries(
      Object.keys(t.rawRows[0].cells)
        .filter((k) => !Object.values(d.headerMapping).includes(k))
        .map((k) => [
          "· " + k,
          uniq(t.rawRows.map((r) => str(r.cells[k]))).join(", "),
        ]),
    ),
  }));
  const meta = Object.keys(props[0] || {}).map((name) => ({
    name,
    status: "Metadata",
    cells: props.map((x) => str(Reflect.get(x, name)) || NA),
    different: false,
  }));
  const full = [...meta, ...rows];
  return (
    <>
      <div className="heading">
        <h1>Compare tables</h1>
        <Link to="/catalog">Back to catalog</Link>
        <Exports
          rows={full.map((r) => ({
            Field: r.name,
            Status: r.status,
            ...Object.fromEntries(ts.map((t, i) => [t.id, r.cells[i]])),
          }))}
          name="comparison"
          formats={["csv"]}
        />
      </div>
      <p>Structural similarity does not imply a relationship.</p>
      <div className="tools">
        <select
          aria-label="Add table"
          value=""
          disabled={ids.length >= 6}
          onChange={(e) => set({ selected: [...ids, e.target.value] })}
        >
          <option value="" disabled>
            Add table (2–6)
          </option>
          {d.tables
            .filter((t) => !ids.includes(t.id))
            .map((t) => (
              <option key={t.id} value={t.id}>
                {qualified(t)}
              </option>
            ))}
        </select>
        {ts.map((t) => (
          <button
            key={t.id}
            onClick={() => set({ selected: ids.filter((x) => x !== t.id) })}
          >
            {qualified(t)} ×
          </button>
        ))}
      </div>
      {ts.length >= 2 && ts.length <= 6 ? (
        <>
          <div className="tools">
            {["All", "Differences only", "Common only"].map((v) => (
              <button
                key={v}
                className={mode === v ? "active" : ""}
                onClick={() => filter(v)}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="scroll box">
            <table>
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Status</th>
                  {ts.map((t) => (
                    <th key={t.id}>{qualified(t)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {full.map((r, i) => (
                  <tr key={i} className={r.different ? "warn" : ""}>
                    <td>{r.name}</td>
                    <td>{r.status}</td>
                    {r.cells.map((v, j) => (
                      <td key={j}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <section>Choose 2 to 6 tables to compare.</section>
      )}
    </>
  );
}
