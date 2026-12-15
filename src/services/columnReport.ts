import type { TableInfo } from "../types";

type Entry = {
  table: TableInfo;
  name: string;
  type: string | null;
  target?: string;
};
export function columnReport(tables: TableInfo[]) {
  const ids = new Set(tables.map((t) => t.id));
  const entries: Entry[] = tables.flatMap((table) =>
    table.columns.map((c) => ({
      table,
      name: c.name,
      type: c.dataType,
      target: c.target,
    })),
  );
  function classify(kind: string, items: Entry[]) {
    const names = [...new Set(items.map((e) => e.name))];
    const types = [
      ...new Set(items.map((e) => e.type).filter((v): v is string => !!v)),
    ];
    const count = new Set(items.map((e) => e.table.id)).size;
    const status =
      types.length > 1
        ? "Different types"
        : items.some((e) => !e.type)
          ? "Type unavailable"
          : "Same type";
    return { kind, names, types, count, status, items };
  }
  const exact = [...Map.groupBy(entries, (e) => e.name).values()].map((items) =>
    classify("Exact name", items),
  );
  const similar = [
    ...Map.groupBy(entries, (e) =>
      e.name.toLowerCase().replace(/[\s_-]+/g, ""),
    ),
  ]
    .filter(([k]) => k)
    .map(([, items]) => classify("Similar spelling", items))
    .filter((g) => g.names.length > 1 && g.count > 1);
  const references = entries
    .filter((e) => e.target && ids.has(e.target))
    .map((e) => classify("Foreign key", [e]));
  const groups = [
    ...exact.filter((g) => g.count > 1),
    ...similar,
    ...references,
  ].sort((a, b) => b.count - a.count || a.names[0].localeCompare(b.names[0]));
  return {
    groups,
    shared: exact.filter((g) => g.count > 1).length,
    common: exact.filter((g) => g.count === tables.length).length,
    conflicts: exact.filter(
      (g) => g.count > 1 && g.status === "Different types",
    ).length,
    similar: similar.length,
    references: references.length,
  };
}
export type MatchGroup = ReturnType<typeof columnReport>["groups"][number];
export function reportRows(groups: MatchGroup[], total: number) {
  return groups.flatMap((g) =>
    g.items.map((e) => ({
      Match: g.kind,
      "Column group": g.names.join(" / "),
      "Source tables": g.count,
      "Tables in report": total,
      "Type comparison": g.kind === "Foreign key" ? "See metadata" : g.status,
      Schema: e.table.schemaName,
      Table: e.table.tableName,
      Column: e.name,
      "Data type": e.type ?? "Not available",
      "Referenced table": g.kind === "Foreign key" ? e.target : "",
    })),
  );
}
