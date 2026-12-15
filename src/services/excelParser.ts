import * as X from "xlsx";
import * as cp from "xlsx/dist/cpexcel.full.mjs";
X.set_cptable(cp);
import { match, str } from "./metadataProcessor";
import type { Sheet } from "../types";
export function workbook(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  function csv() {
    if (bytes[0] === 255 && bytes[1] === 254)
      return new TextDecoder("utf-16le").decode(buffer);
    if (bytes[0] === 254 && bytes[1] === 255)
      return new TextDecoder("utf-16be").decode(buffer);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
      return new TextDecoder("windows-1252").decode(buffer);
    }
  }
  const book =
    bytes[0] === 208 || (bytes[0] === 80 && bytes[1] === 75)
      ? X.read(buffer, { type: "array", cellDates: true, raw: true })
      : X.read(csv(), { type: "string", raw: true, cellDates: true });
  return book.SheetNames.map((name) => {
    const sheet = book.Sheets[name];
    const matrix = X.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: null,
      blankrows: true,
      raw: true,
    });
    const offset = X.utils.decode_range(sheet["!ref"] || "A1").s.r;
    const seen = new Set<string>();
    const headers = (matrix.shift() || []).map((v, i) => {
      const base = str(v) || "Unnamed " + (i + 1);
      let h = base,
        n = 1;
      while (seen.has(h)) h = base + " (" + ++n + ")";
      seen.add(h);
      return h;
    });
    const info: Sheet = {
      name,
      headers,
      count: matrix.length,
      preview: matrix.slice(0, 10),
      mapping: match(headers),
    };
    return {
      info,
      rows: () =>
        matrix.map((row, i) => ({
          sheetName: name,
          rowIndex: offset + i + 2,
          cells: Object.fromEntries(headers.map((h, j) => [h, row[j]])),
        })),
    };
  });
}
