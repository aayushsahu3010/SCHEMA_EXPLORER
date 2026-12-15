import * as X from "xlsx";
import { mkdirSync, writeFileSync } from "node:fs";
import * as fs from "node:fs";
X.set_fs(fs);
const dir = "tests/fixtures/";
mkdirSync(dir, { recursive: true });
const headers = [
  "schema_name",
  "table_name",
  "geometry_column",
  "geometry_type",
  "srid",
  "column_details",
  "created_at",
  "updated_at",
  "owner",
];
function sample(n: number, m: number) {
  return Array.from({ length: n }, (_, i) => {
    const type = ["PointZ", "MULTIPOLYGON", "Linestring", "polygon", ""][i % 5];
    return [
      "area_" + (i % 2),
      "layer_" + i,
      type ? "shape" : "",
      type,
      type ? (i % 2 ? 4326 : 3857) : "",
      JSON.stringify(
        Array.from({ length: m }, (_, j) => ({
          column_name:
            j === 0
              ? "id"
              : j === 1 && type
                ? "shape"
                : j === 2
                  ? "unique_" + i
                  : "field_" + j,
          data_type:
            j === 1 && type
              ? "geometry"
              : j === 0 && i % 2
                ? "bigint"
                : "integer",
          ordinal_position: j + 1,
          primary_key: j === 0,
          description: "TEST DATA",
        })),
      ),
      "2024-01-0" + ((i % 8) + 1),
      "2025-03-01",
      "TEST DATA",
    ];
  });
}
const small = sample(10, 6);
function book(name: string, rows: unknown[][], multi = false) {
  const b = X.utils.book_new();
  if (multi)
    X.utils.book_append_sheet(
      b,
      X.utils.aoa_to_sheet([["TEST DATA"], ["notes"]]),
      "Notes",
    );
  X.utils.book_append_sheet(
    b,
    X.utils.aoa_to_sheet([headers, ...rows]),
    "TEST DATA",
  );
  if (multi)
    X.utils.book_append_sheet(b, X.utils.aoa_to_sheet([["extra"]]), "Other");
  X.writeFile(b, dir + name + "_TEST_FIXTURE.xlsx");
  if (name === "small_valid")
    X.writeFile(b, dir + name + "_TEST_FIXTURE.xls", { bookSST: true });
}
book("small_valid", small);
book("multi_sheet", small, true);
book("edge_cases", [
  small[0],
  small[0],
  ["area_0", "layer_0", "center", "POINT", 4326, '{"id":{"type":"text"}}'],
  ["a", "broken", "", "odd", "x", "[bad", "invalid"],
  [],
  ["", "missing"],
  ["a", "empty"],
  [
    "a",
    "encoded",
    "",
    "",
    "",
    JSON.stringify(
      JSON.stringify([
        {
          attname: "ref",
          typname: "int",
          foreign_key: "area_0.layer_0.id",
          custom: { x: 2 },
        },
      ]),
    ),
  ],
  ["a", "orphan", "", "", "", '[{"name":"k","foreign_key":"z.t"}]'],
]);
writeFileSync(
  dir + "renamed_headers_TEST_FIXTURE.csv",
  X.utils.sheet_to_csv(
    X.utils.aoa_to_sheet([
      [
        "namespace_custom",
        "relation_custom",
        "geom_column",
        "geometry",
        "epsg",
        "details",
        "created",
        "updated",
        "owner",
      ],
      ...small,
    ]),
  ),
);
book("large_synthetic", sample(2000, 30));
