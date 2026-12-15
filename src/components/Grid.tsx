import { useMemo, useState, useRef, useEffect, type ReactNode } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  type SortingState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  Settings2,
} from "lucide-react";
import { str } from "../services/metadataProcessor";
import { NA, uniq } from "../services/selectors";
import { download } from "../services/export";
import type { Dict } from "../types";
export function CopyText({ value }: { value: string }) {
  const [ok, done] = useState(false);
  return (
    <button
      className="plain"
      aria-label={"Copy " + value}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(value);
          done(true);
          setTimeout(() => done(false), 1400);
        } catch {
          prompt("Copy text", value);
        }
      }}
    >
      {ok ? <Check /> : <Copy />}
    </button>
  );
}
export function Filter({
  label,
  values,
  value,
  on,
}: {
  label: string;
  values: string[];
  value: string;
  on: (v: string) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => on(e.target.value)}
    >
      <option value="">{label}</option>
      {uniq(values).map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  );
}
export function Exports({
  rows,
  name,
  formats = ["csv", "xlsx", "json"],
}: {
  rows: object[];
  name: string;
  formats?: string[];
}) {
  return (
    <details className="menu">
      <summary>Export ▾</summary>
      <div className="popup">
        {formats.map((f) => (
          <button
            key={f}
            onClick={(e) => {
              download(rows, name, f);
              e.currentTarget.closest("details")!.open = false;
            }}
          >
            {f.toUpperCase()}
          </button>
        ))}
      </div>
    </details>
  );
}
export function Grid({
  rows,
  open,
  detail,
  select,
  actionWidth = 55,
  card,
  highlight,
  paginate = false,
  groupBy,
  initialSort = [],
}: {
  rows: Dict[];
  open?: (i: number) => void;
  detail?: (i: number) => ReactNode;
  select?: (i: number) => ReactNode;
  actionWidth?: number;
  card?: (i: number) => ReactNode;
  highlight?: string;
  paginate?: boolean;
  groupBy?: string;
  initialSort?: SortingState;
}) {
  const [sorting, sort] = useState<SortingState>(initialSort),
    [hidden, hide] = useState<string[]>([]),
    [page, go] = useState(0),
    [size, limit] = useState(25),
    [expanded, expand] = useState(-1),
    [closed, close] = useState<string[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const columns = useMemo(
    () =>
      [...new Set(rows.flatMap(Object.keys))].map((k) => ({
        id: k,
        accessorFn: (r: Dict) => r[k],
        size: k === "Ordinal" || k === "Columns" ? 110 : 190,
        minSize: 76,
      })),
    [rows],
  );
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: sort,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    columnResizeMode: "onChange",
  });
  const sorted = table.getRowModel().rows;
  const shown = useMemo(() => {
    if (!groupBy) return sorted.map((r) => ({ i: r.index, key: "", n: 0 }));
    return [
      ...Map.groupBy(sorted, (r) => str(r.original[groupBy]) || NA),
    ].flatMap(([key, list]) => [
      { key, n: list.length, i: -1 },
      ...(closed.includes(key)
        ? []
        : list.map((r) => ({ i: r.index, key: "", n: 0 }))),
    ]);
  }, [sorted, groupBy, closed]);
  const start = paginate ? page * size : 0,
    items = paginate ? shown.slice(start, start + size) : shown;
  const virtual = useVirtualizer({
    count: items.length,
    getScrollElement: () => ref.current,
    estimateSize: () => 42,
    overscan: 10,
    enabled: !card,
  });
  useEffect(() => {
    go(0);
    expand(-1);
    if (ref.current) ref.current.scrollTop = 0;
  }, [rows, groupBy]);
  useEffect(() => {
    if (highlight) {
      const i = shown.findIndex((x) => rows[x.i]?.Column === highlight);
      if (i >= 0) virtual.scrollToIndex(i, { align: "center" });
    }
  }, [highlight, rows, shown, virtual]);
  const headers = table.getFlatHeaders().filter((h) => !hidden.includes(h.id));
  const windowRows = virtual.getVirtualItems();
  return (
    <>
      <div className="tools">
        <strong>{rows.length.toLocaleString()} results</strong>
        <details className="menu">
          <summary>
            <Settings2 /> Columns
          </summary>
          <div className="popup">
            {columns.map((c) => (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={!hidden.includes(c.id)}
                  onChange={() =>
                    hide(
                      hidden.includes(c.id)
                        ? hidden.filter((k) => k !== c.id)
                        : [...hidden, c.id],
                    )
                  }
                />{" "}
                {c.id}
              </label>
            ))}
          </div>
        </details>
        {paginate && (
          <>
            <select
              aria-label="Page size"
              value={size}
              onChange={(e) => {
                limit(+e.target.value);
                go(0);
              }}
            >
              {[25, 50, 100].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <button disabled={!page} onClick={() => go(page - 1)}>
              Previous
            </button>
            {page + 1} / {Math.max(1, Math.ceil(rows.length / size))}
            <button
              disabled={start + size >= rows.length}
              onClick={() => go(page + 1)}
            >
              Next
            </button>
          </>
        )}
      </div>
      {!rows.length ? (
        <section>No matching records.</section>
      ) : card ? (
        <div className="cards">
          {items.map((x) => (
            <section key={x.i}>{card(x.i)}</section>
          ))}
        </div>
      ) : (
        <div className="scroll gridbox" ref={ref}>
          <table
            style={{
              tableLayout: "fixed",
              width: headers.reduce(
                (s, h) => s + h.getSize(),
                select || detail ? actionWidth : 0,
              ),
            }}
          >
            <thead>
              <tr>
                {(select || detail) && (
                  <th style={{ width: actionWidth }}>
                    {actionWidth > 55 ? "Connections" : ""}
                  </th>
                )}
                {headers.map((h) => (
                  <th key={h.id} style={{ width: h.getSize() }}>
                    <button
                      title={
                        h.id === "Ordinal"
                          ? "Original column position in the table, starting at 1"
                          : "Sort by " +
                            h.id +
                            " · Shift-click to add another sort"
                      }
                      className="plain"
                      onClick={h.column.getToggleSortingHandler()}
                    >
                      {h.id}{" "}
                      {h.column.getIsSorted() === "desc"
                        ? "↓"
                        : h.column.getIsSorted()
                          ? "↑"
                          : "↕"}
                    </button>
                    <span
                      className="resize"
                      onMouseDown={h.getResizeHandler()}
                      onTouchStart={h.getResizeHandler()}
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr style={{ height: windowRows[0]?.start || 0 }} />
              {windowRows.map((v) => {
                const { i, key, n } = items[v.index],
                  r = rows[i];
                return (
                  <tr
                    key={v.index}
                    data-index={v.index}
                    ref={virtual.measureElement}
                    className={
                      highlight && r?.Column === highlight ? "active" : ""
                    }
                    tabIndex={open ? 0 : undefined}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        e.target === e.currentTarget &&
                        i >= 0
                      )
                        open?.(i);
                    }}
                    onClick={() => i >= 0 && open?.(i)}
                    style={{ cursor: open ? "pointer" : "auto" }}
                  >
                    {n ? (
                      <td colSpan={headers.length + 1}>
                        <button
                          onClick={() =>
                            close(
                              closed.includes(key)
                                ? closed.filter((x) => x !== key)
                                : [...closed, key],
                            )
                          }
                        >
                          {closed.includes(key) ? "▸" : "▾"} {key} ({n})
                        </button>
                      </td>
                    ) : (
                      <>
                        {(select || detail) && (
                          <td onClick={(e) => e.stopPropagation()}>
                            {select?.(i)}
                            {detail && (
                              <button
                                className="plain"
                                aria-label="Column properties"
                                onClick={() => expand(i === expanded ? -1 : i)}
                              >
                                {i === expanded ? (
                                  <ChevronDown />
                                ) : (
                                  <ChevronRight />
                                )}
                              </button>
                            )}
                          </td>
                        )}
                        {headers.map((h, j) => (
                          <td key={h.id} title={str(r[h.id]) || NA}>
                            <div className="cell">
                              {h.id === "Flags" && r.Flags ? (
                                <span className="badge">{str(r.Flags)}</span>
                              ) : (
                                <span>{str(r[h.id]) || NA}</span>
                              )}
                              {["Column", "Table"].includes(h.id) && (
                                <CopyText value={str(r[h.id])} />
                              )}
                            </div>
                            {j === 0 && expanded === i && detail && (
                              <pre>{detail(i)}</pre>
                            )}
                          </td>
                        ))}
                      </>
                    )}
                  </tr>
                );
              })}
              <tr
                style={{
                  height:
                    virtual.getTotalSize() - (windowRows.at(-1)?.end || 0),
                }}
              />
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
