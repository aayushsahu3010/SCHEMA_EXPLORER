import { expect, it } from "vitest";
import { columnReport, reportRows } from "../../src/services/columnReport";
import { processRows } from "../../src/services/metadataProcessor";
it("separates spelling suggestions, type conflicts and explicit references", () => {
  const data = processRows(
    ["one", "two", "three"].map((t, i) => ({
      sheetName: "sample",
      rowIndex: i + 2,
      cells: {
        s: "s",
        t,
        c: JSON.stringify([
          { name: "id", type: i ? "integer" : "text" },
          { name: i ? "state_code" : "StateCode", type: "text" },
          ...(i
            ? []
            : [
                { name: "ref", foreign_key: "s.two.id" },
                { name: "id", type: "bigint" },
              ]),
        ]),
      },
    })),
    { schema_name: "s", table_name: "t", column_details: "c" },
    "",
    "",
    "",
  );
  const result = columnReport(data.tables);
  expect(result).toMatchObject({
    common: 1,
    shared: 2,
    similar: 1,
    references: 1,
    conflicts: 1,
  });
  expect(
    reportRows(result.groups, 3).filter(
      (r) => r.Match === "Exact name" && r.Column === "id",
    ),
  ).toHaveLength(4);
  expect(columnReport(data.tables.slice(1))).toMatchObject({
    common: 2,
    similar: 0,
    references: 0,
    conflicts: 0,
  });
});
