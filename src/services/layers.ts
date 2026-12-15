import type { TableInfo } from "../types";

export type Scope = "All connections" | "Same layer" | "Different layers";
export interface Pair {
  a: TableInfo;
  b: TableInfo;
  cross: boolean;
  names: string[];
}
export function connections(tables: TableInfo[], field = "") {
  const index = new Map<string, TableInfo[]>();
  for (const t of tables)
    for (const name of new Set(t.columns.map((c) => c.name))) {
      if (field && name !== field) continue;
      if (!index.has(name)) index.set(name, []);
      index.get(name)!.push(t);
    }
  const pairs: Pair[] = [];
  const bySource = new Map<TableInfo, Map<TableInfo, Pair>>();
  for (const [name, group] of index) {
    for (let i = 0; i < group.length - 1; i++) {
      const a = group[i];
      if (!bySource.has(a)) bySource.set(a, new Map());
      const found = bySource.get(a)!;
      for (let j = i + 1; j < group.length; j++) {
        const b = group[j];
        let pair = found.get(b);
        if (!pair) {
          pair = {
            a,
            b,
            cross: a.schemaName.trim() !== b.schemaName.trim(),
            names: [],
          };
          found.set(b, pair);
          pairs.push(pair);
        }
        pair.names.push(name);
      }
    }
  }
  return pairs;
}
export function inScope(pair: Pair, scope: Scope) {
  return (
    scope === "All connections" || pair.cross === (scope === "Different layers")
  );
}
export const cellWidth = 218,
  cellHeight = 43;
export function pack(tables: TableInfo[], closed: Set<string>) {
  const groups = [...Map.groupBy(tables, (t) => t.schemaName.trim())].sort(
    (a, b) => b[1].length - a[1].length,
  );
  const lanes = Array.from(
    {
      length: Math.min(
        groups.length,
        Math.max(2, Math.ceil(Math.sqrt(groups.length))),
      ),
    },
    () => 0,
  );
  const cols = Math.min(
    4,
    Math.max(2, Math.ceil(Math.sqrt((groups[0]?.[1].length || 1) / 5))),
  );
  const width = cols * cellWidth + 34;
  return groups.map(([name, members], index) => {
    const lane = lanes.indexOf(Math.min(...lanes));
    const x = lane * (width + 135),
      y = lanes[lane],
      collapsed = closed.has(name);
    const height = collapsed
      ? 72
      : Math.ceil(members.length / cols) * cellHeight + 94;
    lanes[lane] += height + 90;
    return {
      name,
      index,
      x,
      y,
      width,
      height,
      collapsed,
      members,
      positions: members.map((t, i) => ({
        t,
        x: x + 22 + (i % cols) * cellWidth,
        y: y + 72 + Math.floor(i / cols) * cellHeight,
      })),
    };
  });
}
