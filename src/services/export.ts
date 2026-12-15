import * as X from "xlsx";
import { str } from "./metadataProcessor";
export function safe(v: unknown) {
  const s = str(v);
  return /^\s*[=+@-]/.test(s) ? "'" + s : s;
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
