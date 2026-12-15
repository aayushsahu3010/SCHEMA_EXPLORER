import { workbook } from "../services/excelParser";
import { processRows } from "../services/metadataProcessor";
let sheets: ReturnType<typeof workbook>, fileName: string;
self.onmessage = async ({ data }) => {
  try {
    if (data.file) {
      fileName = data.file.name;
      sheets = workbook(await data.file.arrayBuffer());
      self.postMessage({ list: sheets.map((s) => s.info) });
    } else {
      const s = sheets[data.index];
      const result = processRows(
        s.rows(),
        data.map,
        fileName,
        s.info.name,
        new Date().toISOString(),
        (n) => self.postMessage({ n }),
      );
      self.postMessage({ result, info: s.info });
    }
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
