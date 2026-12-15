import { z } from "zod";
import type {
  ColumnInfo,
  Dict,
  ImportIssue,
  ImportResult,
  Mapping,
  RawRow,
  TableInfo,
} from "../types";
export const aliases: Record<string, string[]> = {
  schema_name: ["schema", "namespace"],
  table_name: ["table", "relation"],
  geometry_column: ["geomcolumn", "geom", "geometrycolumnname"],
  geometry_type: ["geomtype", "geometry", "spatialtype"],
  srid: ["crs", "epsg"],
  column_details: ["columns", "details", "columninfo"],
  created_at: ["created", "createdon"],
  updated_at: ["updated", "modified", "updatedon"],
};
export const fields = Object.keys(aliases);
const clean = (v: string) => v.toLowerCase().replace(/[\s_-]/g, "");
export function match(headers: string[]) {
  return Object.fromEntries(
    fields.map((k) => [
      k,
      headers.find((h) => clean(h) === clean(k)) ||
        headers.find((h) => aliases[k].includes(clean(h))) ||
        "",
    ]),
  );
}
export const bases = [
  "POINT",
  "MULTIPOINT",
  "LINESTRING",
  "MULTILINESTRING",
  "POLYGON",
  "MULTIPOLYGON",
  "GEOMETRYCOLLECTION",
  "GEOMETRY",
];
export function group(v: string) {
  const b = v
    .trim()
    .toUpperCase()
    .replace(/\s*(ZM|Z|M)$/, "");
  return bases.includes(b) ? b : "Other";
}
export const str = (v: unknown) =>
  v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
export function date(v: unknown) {
  if (!str(v).trim() || typeof v === "boolean") return null;
  const s = String(v).trim();
  if (/^\d+:\d+/.test(s)) return null;
  if (/^\d{4}-\d\d-\d\d/.test(s)) {
    const check = new Date(s.slice(0, 10));
    if (isNaN(+check) || check.toISOString().slice(0, 10) !== s.slice(0, 10))
      return null;
  }
  const d =
    typeof v === "number"
      ? new Date(Date.UTC(1899, 11, v < 60 ? 31 : 30) + v * 86400000)
      : v instanceof Date
        ? v
        : new Date(s);
  return isNaN(+d) ? null : d.toISOString();
}
const obj = (v: unknown): v is Dict =>
  !!v && typeof v === "object" && !Array.isArray(v);
export function decode(text: string): unknown {
  let value: unknown = text;
  for (let i = 0; i < 2 && typeof value === "string"; i++) {
    if (!value.trim()) return null;
    value = JSON.parse(value, (k, v) =>
      ["__proto__", "constructor", "prototype"].includes(k) ? undefined : v,
    );
  }
  return value;
}
export function parse(text: string, warn: (msg: string) => void) {
  const columns: ColumnInfo[] = [];
  let value: unknown;
  try {
    value = decode(text);
  } catch (e) {
    warn("JSON parse failed: " + String(e));
    return columns;
  }
  if (value == null) return columns;
  if (!obj(value) && !Array.isArray(value)) {
    warn("Unexpected JSON shape");
    return columns;
  }
  for (const [key, p] of Object.entries(value)) {
    if (!obj(p)) {
      warn("Unexpected column definition " + key);
      continue;
    }
    const name = ["column_name", "name", "column", "attname"].find((k) =>
      str(p[k]).trim(),
    );
    const type = ["data_type", "type", "udt_name", "typname"].find((k) =>
      str(p[k]).trim(),
    );
    const n = name ? str(p[name]) : Array.isArray(value) ? "" : key;
    if (!n.trim()) {
      warn("Missing column name");
      continue;
    }
    columns.push({
      name: n,
      dataType: type ? str(p[type]) : null,
      properties: p,
      sourceKeys: { name: name || "object key", type },
      isGeometry: false,
    });
  }
  return columns;
}
export function count(t: TableInfo) {
  return new Set(t.columns.map((c) => c.name)).size;
}
export const identity = (s: string, t: string) =>
  [s, t]
    .map((x) => x.trim().replaceAll("%", "%25").replaceAll(".", "%2E"))
    .join(".");
export const qualified = (t: TableInfo) => t.schemaName + "." + t.tableName;
const required = z.string().trim().min(1);
export function processRows(
  raw: RawRow[],
  headerMapping: Mapping,
  fileName: string,
  sheetName: string,
  importedAt: string,
  progress = (n: number) => {
    void n;
  },
): ImportResult {
  const map = new Map<string, TableInfo>(),
    issues: ImportIssue[] = [],
    seen = new Set<string>();
  let skipped = 0,
    duplicateRowsMerged = 0,
    blank = 0;
  function issue(
    r: RawRow,
    t: TableInfo | undefined,
    field: string,
    code: string,
    message: string,
  ) {
    const value: ImportIssue = {
      sheetName,
      rowIndex: r.rowIndex,
      field,
      code,
      message,
      id: t?.id,
      severity: t ? "warning" : "error",
    };
    issues.push(value);
    t?.warnings.push(value);
  }
  raw.forEach((r, i) => {
    if (i % 100 === 0) progress(i);
    if (!Object.values(r.cells).some((v) => str(v).trim())) {
      blank++;
      skipped++;
      return;
    }
    const get = (field: string) =>
      headerMapping[field] ? r.cells[headerMapping[field]] : null;
    const schemaName = str(get("schema_name")),
      tableName = str(get("table_name"));
    if (
      !required.safeParse(schemaName).success ||
      !required.safeParse(tableName).success
    ) {
      skipped++;
      issue(
        r,
        undefined,
        schemaName.trim() ? "table_name" : "schema_name",
        "MISSING_REQUIRED_FIELD",
        "Missing schema or table name",
      );
      return;
    }
    const id = identity(schemaName, tableName);
    const signature = JSON.stringify(r.cells);
    if (seen.has(signature)) duplicateRowsMerged++;
    seen.add(signature);
    const t: TableInfo = map.get(id) ?? {
      id,
      schemaName,
      tableName,
      rawRows: [],
      rawColumnDetails: [],
      geometries: [],
      columns: [],
      warnings: [],
      createdAt: null,
      updatedAt: null,
      isSpatial: false,
    };
    map.set(id, t);
    t.rawRows.push(r);
    const warn = (field: string, code: string, msg: string) =>
      issue(r, t, field, code, msg);
    for (const k of ["created_at", "updated_at"]) {
      const d = date(get(k));
      if (!d && str(get(k)).trim())
        warn(k, "INVALID_DATE", "Invalid date " + str(get(k)));
      if (d && k === "created_at" && (!t.createdAt || t.createdAt > d))
        t.createdAt = d;
      if (d && k === "updated_at" && (!t.updatedAt || t.updatedAt < d))
        t.updatedAt = d;
    }
    const spatial = (k: string) =>
      /^null$/i.test(str(get(k)).trim()) ? "" : str(get(k));
    const original = spatial("geometry_type"),
      geometryType = original.trim().toUpperCase() || null,
      columnName = spatial("geometry_column").trim() || null;
    const code = spatial("srid").trim(),
      srid =
        code && /^[+-]?\d+$/.test(code) && Number.isSafeInteger(+code)
          ? +code
          : null;
    if (code && srid === null)
      warn("srid", "INVALID_SRID", "Invalid SRID " + code);
    if (geometryType && group(original) === "Other")
      warn("geometry_type", "UNKNOWN_TYPE", "Unknown geometry " + original);
    if (columnName || geometryType || code) {
      t.isSpatial ||= !!(columnName || geometryType);
      const g = t.geometries.find(
        (g) =>
          g.columnName === columnName &&
          g.geometryType === geometryType &&
          g.srid === srid,
      );
      if (g) g.sourceRowIndexes.push(r.rowIndex);
      else {
        if (columnName && t.geometries.some((g) => g.columnName === columnName))
          warn(
            "geometry_column",
            "CONFLICT",
            "Conflicting geometry for " + columnName,
          );
        t.geometries.push({
          columnName,
          geometryType,
          original,
          srid,
          sourceRowIndexes: [r.rowIndex],
        });
      }
    }
    const text = str(get("column_details"));
    t.rawColumnDetails.push(text);
    for (const c of parse(text, (msg) =>
      warn(
        "column_details",
        msg.startsWith("JSON") ? "JSON_PARSE_FAILED" : "JSON_SHAPE",
        msg,
      ),
    )) {
      const same = t.columns.filter((x) => x.name === c.name);
      if (
        same.some(
          (x) =>
            JSON.stringify(Object.entries(x.properties).sort()) ===
            JSON.stringify(Object.entries(c.properties).sort()),
        )
      )
        continue;
      if (same.length)
        warn(
          "column_details",
          "CONFLICT",
          "Conflicting definitions of " + c.name,
        );
      t.columns.push(c);
    }
  });
  const tables = [...map.values()];
  for (const t of tables)
    for (const c of t.columns) {
      c.isGeometry =
        t.geometries.some((g) => g.columnName === c.name) ||
        /^(geometry|geography)\b/i.test(c.dataType || "");
      const p = c.properties,
        f = p.foreign_key ?? p.references ?? p.fk;
      if (
        !p.referenced_table &&
        !p.foreign_table &&
        (!f || /^(false|no|0)$/i.test(str(f)))
      )
        continue;
      const ref = obj(f) ? f : p;
      const parts = typeof f === "string" ? f.split(".") : [];
      const s = str(
        ref.referenced_schema ??
          ref.foreign_schema ??
          (obj(f) ? (ref.schema ?? ref.schema_name) : undefined) ??
          parts[0],
      );
      const a = str(
        ref.referenced_table ??
          ref.foreign_table ??
          (obj(f) ? (ref.table ?? ref.table_name) : undefined) ??
          parts[1],
      );
      const col = str(
        ref.referenced_column ??
          ref.foreign_column ??
          (obj(f) ? (ref.column ?? ref.column_name) : undefined) ??
          parts[2],
      );
      const target =
        s && a && parts.length <= 3 ? map.get(identity(s, a)) : undefined;
      if (target && (!col || target.columns.some((x) => x.name === col)))
        c.target = target.id;
      else
        issue(
          t.rawRows[0],
          t,
          "column_details",
          "UNRESOLVED_FK",
          "Unresolved foreign key on " + c.name,
        );
    }
  progress(raw.length);
  return {
    raw,
    tables,
    fileName,
    sheetName,
    importedAt,
    headerMapping,
    issues,
    totals: {
      rows: raw.length,
      skipped,
      blank,
      schemas: new Set(tables.map((t) => t.schemaName.trim())).size,
      tables: tables.length,
      columns: tables.reduce((n, t) => n + count(t), 0),
      spatialTables: tables.filter((t) => t.isSpatial).length,
      duplicateRowsMerged,
      issues: issues.length,
    },
  };
}
