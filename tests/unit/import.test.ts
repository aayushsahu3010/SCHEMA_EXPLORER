import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { workbook } from "../../src/services/excelParser";
import {
  match,
  group,
  date,
  parse,
  processRows,
} from "../../src/services/metadataProcessor";
import { safe } from "../../src/services/export";
function sheets(name: string, ext = "xlsx") {
  return workbook(
    new Uint8Array(
      readFileSync("tests/fixtures/" + name + "_TEST_FIXTURE." + ext),
    ).buffer,
  );
}
function sample(name: string, ext = "xlsx") {
  const s = sheets(name, ext)[0];
  return processRows(s.rows(), s.info.mapping, name, s.info.name, "");
}
it("detects normalized headers", () =>
  expect(match(["Schema Name", "TABLE-name", "EPSG"])).toMatchObject({
    schema_name: "Schema Name",
    table_name: "TABLE-name",
    srid: "EPSG",
  }));
it("reads both Excel formats", () => {
  for (const e of ["xls", "xlsx"])
    expect(sample("small_valid", e).totals).toMatchObject({
      schemas: 2,
      tables: 10,
      columns: 60,
      spatialTables: 8,
      issues: 0,
    });
});
it("maps CSV and previews sheets", () => {
  const s = sheets("renamed_headers", "csv")[0];
  expect(
    processRows(
      s.rows(),
      {
        ...s.info.mapping,
        schema_name: "namespace_custom",
        table_name: "relation_custom",
      },
      "",
      "",
      "",
    ).tables,
  ).toHaveLength(10);
  expect(sheets("multi_sheet").map((x) => x.info.preview.length)).toEqual([
    1, 10, 0,
  ]);
});
it("merges, retains variants, isolates errors and resolves explicit keys", () => {
  const d = sample("edge_cases");
  expect(d.totals).toMatchObject({
    duplicateRowsMerged: 1,
    blank: 1,
    skipped: 2,
    tables: 5,
  });
  expect(d.tables[0].geometries).toHaveLength(2);
  expect(d.tables[0].columns).toHaveLength(7);
  expect(d.tables[3].columns[0].target).toBe("area_0.layer_0");
  expect(d.issues.map((x) => x.code)).toEqual(
    expect.arrayContaining([
      "JSON_PARSE_FAILED",
      "INVALID_DATE",
      "INVALID_SRID",
      "MISSING_REQUIRED_FIELD",
      "CONFLICT",
      "UNRESOLVED_FK",
    ]),
  );
});
it("handles safe shapes", () => {
  const p = (s: string) =>
    parse(s, () => {
      throw Error();
    });
  expect(p('{"x":{"type":"text","__proto__":{},"extra":2}}')[0]).toMatchObject({
    name: "x",
    properties: { extra: 2 },
  });
  expect(p("null")).toEqual([]);
  expect(
    p(JSON.stringify('[{"attname":"n","typname":"int"}]'))[0].dataType,
  ).toBe("int");
});
it("validates dates and geometry", () => {
  expect(date(25569)).toBe("1970-01-01T00:00:00.000Z");
  expect(date("2022-02-31")).toBeNull();
  expect(group("point zm")).toBe("POINT");
  expect(group("foo")).toBe("Other");
});
it("guards spreadsheet exports", () => {
  for (const c of "=+-@") expect(safe(c + "foo")).toBe("'" + c + "foo");
});
