import Fuse from "fuse.js";
import { count, qualified, group, str } from "./metadataProcessor";
import type { ImportResult, TableInfo, ColumnInfo, Dict } from "../types";
export const NA = "Not available";
export const uniq = (values: string[]) =>
  [...new Set(values.filter(Boolean))].sort();
export const geo = (t: TableInfo) => uniq(t.geometries.map((g) => g.original));
export const codes = (t: TableInfo) =>
  uniq(t.geometries.map((g) => str(g.srid)));
export const types = (t: TableInfo) => uniq(geo(t).map(group));
export const complete = (t: TableInfo) =>
  !!(
    t.createdAt &&
    t.updatedAt &&
    t.columns.length &&
    (!t.isSpatial ||
      t.geometries.some(
        (g) => g.columnName && g.geometryType && g.srid != null,
      ))
  );
export function stats(d: ImportResult) {
  const { tables, columns, schemas, spatialTables, issues } = d.totals;
  return {
    schemas,
    tables,
    columns,
    spatialTables,
    nonSpatial: tables - spatialTables,
    geometryTypes: uniq(d.tables.flatMap(types)).length,
    srids: uniq(d.tables.flatMap(codes)).length,
    completeness:
      (tables
        ? Math.round((d.tables.filter(complete).length * 100) / tables)
        : 0) + "%",
    issues,
  };
}
export function record(t: TableInfo) {
  return {
    Schema: t.schemaName,
    Table: t.tableName,
    Columns: count(t),
    "Geometry columns": t.geometries
      .map((g) => g.columnName)
      .filter(Boolean)
      .join(", "),
    "Geometry type": geo(t).join(", "),
    SRID: codes(t).join(", "),
    Created: t.createdAt,
    Updated: t.updatedAt,
  };
}
export function badges(c: ColumnInfo) {
  const positive = (v: unknown) => /^(true|yes|1|t)$/i.test(str(v));
  const p = c.properties;
  return [
    c.isGeometry ? "Geometry" : "",
    positive(p.primary_key ?? p.is_primary_key ?? p.pk) ? "PK" : "",
    c.target || positive(p.foreign_key ?? p.is_foreign_key ?? p.fk) ? "FK" : "",
  ]
    .filter(Boolean)
    .join(" ");
}
export function columnRecord(t: TableInfo, c: ColumnInfo) {
  const extra: Dict = Object.fromEntries(
    Object.entries(c.properties)
      .filter(
        ([k]) =>
          ![
            c.sourceKeys.name,
            c.sourceKeys.type,
            "ordinal_position",
            "ordinal",
          ].includes(k),
      )
      .map(([k, v]) => ["· " + k, v]),
  );
  return {
    Column: c.name,
    Type: c.dataType,
    Table: t.tableName,
    Schema: t.schemaName,
    Ordinal: c.properties.ordinal_position ?? c.properties.ordinal,
    Flags: badges(c),
    ...extra,
  };
}
export function build(d: ImportResult) {
  const byId = new Map(d.tables.map((t) => [t.id, t]));
  const schemas = Map.groupBy(d.tables, (t) => t.schemaName.trim());
  const columns = d.tables.flatMap((t) => t.columns.map((c) => ({ c, t })));
  const search = new Fuse(
    d.tables.map((t) => ({
      id: t.id,
      name: qualified(t),
      columns: t.columns.map((c) => c.name),
    })),
    { keys: ["name", "columns"], threshold: 0, ignoreLocation: true },
  );
  return {
    schemas,
    columns,
    byId,
    search,
    groups: Map.groupBy(columns, (x) => x.c.name),
  };
}
const cache = new WeakMap<ImportResult, ReturnType<typeof build>>();
export function model(d: ImportResult) {
  if (!cache.has(d)) cache.set(d, build(d));
  return cache.get(d)!;
}
export function target(id: string, column = "") {
  return "/explorer?" + new URLSearchParams({ id, column });
}
