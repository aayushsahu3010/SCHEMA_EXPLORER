import { useEffect, useRef, useState } from "react";
import {
  CloudUpload,
  FileSpreadsheet,
  ShieldCheck,
  ArrowRight,
  Check,
  Database,
  FileText,
  ChevronRight,
  Layers3,
  Table2,
  Columns3,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { useApp, set, persist, memory } from "../stores/app";
import { read } from "../services/storage";
import { fields, str } from "../services/metadataProcessor";
import type { Sheet, Mapping, ImportResult } from "../types";
import { download } from "../services/export";
import { Link } from "react-router-dom";
const key = (s: Sheet) => "mapping:" + JSON.stringify([...s.headers].sort());
export function ImportMetadata() {
  const data = useApp((s) => s.data);
  const [list, sheets] = useState<Sheet[]>([]),
    [index, choose] = useState(0),
    [map, mapping] = useState<Mapping>({}),
    [error, fail] = useState(""),
    [busy, progress] = useState(-2),
    [name, fileName] = useState(""),
    [report, show] = useState(!!data && !location.hash.includes("new=1")),
    [over, hover] = useState(false);
  const worker = useRef<Worker | null>(null),
    input = useRef<HTMLInputElement>(null);
  const sheet = list[index];
  useEffect(() => {
    const start = () => show(false);
    window.addEventListener("new-import", start);
    return () => {
      worker.current?.terminate();
      window.removeEventListener("new-import", start);
    };
  }, []);
  function reset() {
    worker.current?.terminate();
    progress(-2);
    sheets([]);
    fail("");
    if (input.current) input.current.value = "";
  }
  async function file(f?: File) {
    if (!f) return;
    reset();
    show(false);
    if (!/\.(xlsx?|csv)$/i.test(f.name))
      return fail("Choose an .xlsx, .xls or .csv file.");
    const limit = Number(import.meta.env.VITE_WARN_MB) || 50;
    if (
      f.size > limit * 1048576 &&
      !confirm("File exceeds " + limit + " MB. Continue?")
    )
      return;
    progress(-1);
    fileName(f.name);
    const w = new Worker(new URL("../workers/import.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    w.onerror = (e) => {
      reset();
      fail(e.message || "File processing failed");
    };
    w.onmessage = async ({ data: m }) => {
      if (m.error) {
        reset();
        fail(m.error);
        return;
      }
      if (m.list) {
        const all: Sheet[] = m.list;
        if (!all.length) {
          reset();
          fail("No worksheets found");
          return;
        }
        for (const s of all)
          try {
            s.mapping = (await read<Mapping>(key(s))) || s.mapping;
          } catch {
            memory();
          }
        if (worker.current !== w) return;
        const score = (s: Sheet) =>
          Object.values(s.mapping).filter(Boolean).length;
        const best = all.reduce((a, b) => (score(b) > score(a) ? b : a));
        sheets(all);
        choose(all.indexOf(best));
        mapping(best.mapping);
        progress(-2);
      } else if (m.result) {
        const d: ImportResult = m.result;
        reset();
        set({ data: d, tabs: [], active: "", column: "", selected: [] });
        show(true);
        await persist({
          dataset: d,
          layout: null,
          [key(m.info)]: d.headerMapping,
        });
      } else progress(m.n);
    };
    w.postMessage({ file: f });
  }
  if (report && data) return <Report d={data} again={() => show(false)} />;
  return (
    <div className="import">
      <div className="heading">
        <div>
          <h1>Import metadata</h1>
          <p>Bring your GIS database structure into GeoSchema Explorer.</p>
        </div>
        {data && <button onClick={() => show(true)}>Last report</button>}
      </div>
      <div className="steps">
        {["Upload file", "Map headers", "Import report"].map((v, i) => (
          <span className={i === (sheet ? 1 : 0) ? "current" : ""} key={v}>
            <b>{sheet && i === 0 ? <Check size={15} /> : i + 1}</b>
            {v}
            {i < 2 && <ChevronRight size={15} />}
          </span>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {busy !== -2 ? (
        <section>
          <h2>
            {busy === -1
              ? "Reading workbook…"
              : "Processing " + busy + " / " + sheet?.count + " rows"}
          </h2>
          <progress
            max={sheet?.count || 1}
            value={busy < 0 ? undefined : busy}
          />
          <button onClick={reset}>Cancel</button>
        </section>
      ) : sheet ? (
        <section>
          <h2>{name}</h2>
          <label>
            Worksheet{" "}
            <select
              value={index}
              onChange={(e) => {
                const n = +e.target.value;
                choose(n);
                mapping(list[n].mapping);
              }}
            >
              {list.map((s, i) => (
                <option value={i} key={i}>
                  {s.name} · {s.count} rows
                </option>
              ))}
            </select>
          </label>
          <div className="scroll preview">
            <table>
              <thead>
                <tr>
                  {sheet.headers.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sheet.preview.map((r, i) => (
                  <tr key={i}>
                    {r.map((v, j) => (
                      <td key={j}>{str(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h2>Map headers</h2>
          <div className="cards">
            {fields.map((k, i) => (
              <label key={k}>
                {k}
                {i < 2 ? " *" : ""}
                <select
                  value={map[k]}
                  onChange={(e) => mapping({ ...map, [k]: e.target.value })}
                >
                  <option value="">Unmapped</option>
                  {sheet.headers.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="tools">
            <button onClick={reset}>Cancel</button>
            <Button
              className="primary"
              disabled={
                !map.schema_name ||
                !map.table_name ||
                map.schema_name === map.table_name ||
                !sheet.count
              }
              onClick={() => {
                if (
                  data &&
                  !confirm("Replace the current dataset and saved canvas?")
                )
                  return;
                progress(0);
                worker.current?.postMessage({ index, map });
              }}
            >
              Import {sheet.count} rows <ArrowRight />
            </Button>
          </div>
        </section>
      ) : (
        <>
          <section className="upload">
            <div
              className={"drop " + (over ? "over" : "")}
              onDragOver={(e) => {
                e.preventDefault();
                hover(true);
              }}
              onDragLeave={() => hover(false)}
              onDrop={(e) => {
                e.preventDefault();
                hover(false);
                file(e.dataTransfer.files[0]);
              }}
            >
              <div className="cloud">
                <CloudUpload size={32} />
              </div>
              <h2>Drop your metadata file here</h2>
              <p>or choose a file from your computer</p>
              <Button
                className="primary"
                onClick={() => input.current?.click()}
              >
                Browse files
              </Button>
              <input
                hidden
                ref={input}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => file(e.target.files?.[0])}
              />
              <div className="formats">
                <FileSpreadsheet /> XLSX <FileSpreadsheet /> XLS <FileText />{" "}
                CSV
              </div>
            </div>
            <div className="privacy">
              <ShieldCheck /> Your data stays on this device. Files are
              processed locally in your browser.
            </div>
          </section>
          <section>
            <h2>
              <Database /> File structure
            </h2>
            <p>
              Use one row per table and geometry column. You can map different
              header names in the next step.
            </p>
            {["Required", "Optional"].map((v, i) => (
              <div className="fieldrow" key={v}>
                <strong>{v}</strong>
                <div>
                  {(i ? fields.slice(2) : fields.slice(0, 2)).map((k) => (
                    <code key={k}>{k}</code>
                  ))}
                </div>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
function Report({ d, again }: { d: ImportResult; again: () => void }) {
  const [q, query] = useState(""),
    [level, severity] = useState("");
  const rows = d.issues.filter(
    (x) =>
      (!level || level === x.severity) &&
      Object.values(x).join(" ").toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="heading">
        <div>
          <h1>Import report</h1>
          <p>
            {d.fileName} · {d.sheetName} ·{" "}
            {new Date(d.importedAt).toLocaleString()}
          </p>
        </div>
        <button onClick={again}>Import another file</button>
        <Link className="primary" to="/">
          Open overview →
        </Link>
      </div>
      <div className="cards">
        {Object.entries(d.totals).map(([k, v], i) => {
          const Icon =
            [Database, FileText, FileText, Layers3, Table2, Columns3][i] ||
            Table2;
          return (
            <section key={k}>
              <Icon /> {k.replace(/[A-Z]/g, (a) => " " + a.toLowerCase())}
              <h1>{v}</h1>
            </section>
          );
        })}
      </div>
      <section>
        <h2>Import issues</h2>
        <p>
          {["error", "warning", "info"]
            .map(
              (l) => d.issues.filter((x) => x.severity === l).length + " " + l,
            )
            .join(" · ")}
        </p>
        <div className="tools">
          <input
            placeholder="Filter issues"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
          <select
            aria-label="Severity"
            onChange={(e) => severity(e.target.value)}
          >
            <option value="">All severities</option>
            {["error", "warning", "info"].map((l) => (
              <option key={l} value={l}>
                {l} ({d.issues.filter((x) => x.severity === l).length})
              </option>
            ))}
          </select>
          <button onClick={() => download(rows, "issues", "csv")}>
            Export CSV
          </button>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {["Row", "Severity", "Field", "Issue", "Table"].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((x, i) => (
                <tr key={i}>
                  <td>{x.rowIndex}</td>
                  <td>{x.severity}</td>
                  <td>{x.field}</td>
                  <td>{x.message}</td>
                  <td>
                    {x.id && (
                      <Link
                        to={"/explorer?" + new URLSearchParams({ id: x.id })}
                      >
                        {x.id}
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p>No matching issues.</p>}
        </div>
      </section>
    </>
  );
}
