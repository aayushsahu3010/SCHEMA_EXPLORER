import { it, expect } from "vitest";
import { connections, inScope, pack } from "../../src/services/layers";
import { processRows } from "../../src/services/metadataProcessor";
const data = processRows(
  [
    ["A", "one", "x", "y"],
    ["A", "two", "x", "y"],
    ["B", "one", "x", "X"],
    ["B", "other", "X", "z"],
  ].map(([s, t, ...names], i) => ({
    rowIndex: i + 2,
    sheetName: "test",
    cells: { s, t, c: JSON.stringify(names.map((name) => ({ name }))) },
  })),
  { schema_name: "s", table_name: "t", column_details: "c" },
  "test",
  "test",
  "",
);
it("counts one pair per table combination, with exact shared names", () => {
  const pairs = connections(data.tables);
  expect(pairs).toHaveLength(4);
  expect(pairs[0].names).toEqual(["x", "y"]);
  expect(pairs.filter((p) => inScope(p, "Same layer"))).toHaveLength(2);
  expect(pairs.filter((p) => inScope(p, "Different layers"))).toHaveLength(2);
  expect(connections(data.tables, "X")).toHaveLength(1);
});
it("keeps all tables in distinct collapsible schema groups", () => {
  const layers = pack(data.tables, new Set(["B"]));
  expect(layers.map((l) => [l.name, l.members.length, l.collapsed])).toEqual([
    ["A", 2, false],
    ["B", 2, true],
  ]);
  expect(layers[1].x).toBeGreaterThan(layers[0].width);
});
