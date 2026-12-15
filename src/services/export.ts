import * as X from "xlsx";
import type { MatchGroup } from "./columnReport";
import { reportRows } from "./columnReport";
import type { TableInfo } from "../types";
import { str } from "./metadataProcessor";
export function safe(v: unknown) {
  const s = str(v);
  return /^\s*[=+@-]/.test(s) ? "'" + s : s;
}
export function reportWorkbook(
  groups: MatchGroup[],
  tables: TableInfo[],
  file: string,
  mode: string,
  q: string,
) {
  const book = X.utils.book_new();
  function sheet(title: string, rows: object[], widths: number[]) {
    const keys = Object.keys(rows[0]);
    const ws = X.utils.aoa_to_sheet([
      keys,
      ...rows.map((row) =>
        keys.map((key) => {
          const v = Reflect.get(row, key);
          return typeof v === "number" && v >= 0 ? v : safe(v);
        }),
      ),
    ]);
    ws["!cols"] = widths.map((wch) => ({ wch }));
    if (title !== "Summary") ws["!autofilter"] = { ref: ws["!ref"]! };
    X.utils.book_append_sheet(book, ws, title);
  }
  const exact = groups.filter((g) => g.kind === "Exact name");
  sheet(
    "Summary",
    [
      ["File", file],
      ["Included tables", tables.length],
      ["Schemas", new Set(tables.map((t) => t.schemaName.trim())).size],
      ["Filter", mode],
      ["Search", q || "All"],
      ["Shared names", exact.length],
      [
        "In every included table",
        exact.filter((g) => g.count === tables.length).length,
      ],
      [
        "Names with different types",
        exact.filter((g) => g.status === "Different types").length,
      ],
      [
        "Similar spellings",
        groups.filter((g) => g.kind === "Similar spelling").length,
      ],
      [
        "Explicit foreign keys",
        groups.filter((g) => g.kind === "Foreign key").length,
      ],
      [
        "Matching rule",
        "Exact names are case-sensitive. Similar spelling ignores case, spaces, hyphens and underscores.",
      ],
      [
        "Interpretation",
        "Matching names alone do not establish a database relationship.",
      ],
      [
        "Details",
        "Each row lists one source definition per match. A column may appear in multiple groups.",
      ],
    ].map(([Metric, Value]) => ({ Metric, Value })),
    [34, 105],
  );
  sheet(
    "Column groups",
    groups.map((g) => ({
      "Column names": g.names.join(" / "),
      Match: g.kind,
      Tables: g.count,
      "Data types": g.types.join(", ") || "Not available",
      Comparison: g.kind === "Foreign key" ? "From metadata" : g.status,
    })),
    [48, 22, 12, 55, 24],
  );
  sheet(
    "Details",
    reportRows(groups, tables.length),
    [22, 42, 18, 20, 24, 28, 54, 38, 34, 55],
  );
  sheet(
    "Included tables",
    tables.map((t) => ({
      Schema: t.schemaName,
      Table: t.tableName,
      Columns: new Set(t.columns.map((c) => c.name)).size,
    })),
    [32, 62, 14],
  );
  blob(
    new Blob([
      X.write(book, { type: "array", bookType: "xlsx", compression: true }),
    ]),
    "shared-columns.xlsx",
  );
}
export function blob(content: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(content);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function download(rows: object[], name: string, format: string) {
  if (format === "json")
    return blob(
      new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" }),
      name + ".json",
    );
  const keys = [...new Set(rows.flatMap(Object.keys))];
  const ws = X.utils.aoa_to_sheet([
    keys.map(safe),
    ...rows.map((r) =>
      keys.map((k) => safe(Object.hasOwn(r, k) ? Reflect.get(r, k) : null)),
    ),
  ]);
  if (format === "csv")
    return blob(
      new Blob(["\ufeff" + X.utils.sheet_to_csv(ws)], { type: "text/csv" }),
      name + ".csv",
    );
  const b = X.utils.book_new();
  X.utils.book_append_sheet(b, ws, "Metadata");
  blob(
    new Blob([X.write(b, { type: "array", bookType: "xlsx" })]),
    name + ".xlsx",
  );
}
