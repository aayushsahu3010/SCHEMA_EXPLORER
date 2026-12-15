import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { workbook } from "../../src/services/excelParser";
import { processRows } from "../../src/services/metadataProcessor";
import { model, stats } from "../../src/services/selectors";
it("indexes table and column names and calculates stats", () => {
  const s = workbook(
    new Uint8Array(readFileSync("tests/fixtures/small_valid_TEST_FIXTURE.xlsx"))
      .buffer,
  )[0];
  const d = processRows(s.rows(), s.info.mapping, "test", "", "");
  expect(stats(d)).toMatchObject({
    tables: 10,
    columns: 60,
    geometryTypes: 4,
    srids: 2,
    completeness: "100%",
  });
  expect(model(d).search.search("unique_3")[0].item.id).toBe("area_1.layer_3");
  expect(model(d).search.search("area_1")).toHaveLength(5);
});
