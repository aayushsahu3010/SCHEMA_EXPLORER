import { Visualizer } from "./Visualizer";
import { Workflow } from "lucide-react";
import { Component, useEffect, useState, useRef, type ReactNode } from "react";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import {
  PanelLeft,
  LayoutDashboard,
  Network,
  Table2,
  Columns3,
  Upload,
  Settings,
  Layers3,
  Search,
  Moon,
  Sun,
  ShieldCheck,
  Database,
} from "lucide-react";
import { useApp, set, persist } from "../stores/app";
import { clear } from "../services/storage";
import { model, target } from "../services/selectors";
import { ImportMetadata } from "./ImportMetadata";
import { Catalog, Columns } from "./Catalog";
import { Explorer } from "./Explorer";
import type { ImportResult } from "../types";
import { Overview } from "./Overview";
import { Compare } from "./Compare";
const links = [
  ["Overview", "/", LayoutDashboard],
  ["Schema Explorer", "/explorer", Network],
  ["Table Catalog", "/catalog", Table2],
  ["Schema Visualizer", "/visualizer", Workflow],
  ["Column Explorer", "/columns", Columns3],
  ["Import Metadata", "/import", Upload],
  ["Settings", "/settings", Settings],
] as const;
class Boundary extends Component<{ children: ReactNode }> {
  state = { error: "" };
  static getDerivedStateFromError(e: Error) {
    return { error: e.message };
  }
  render() {
    return this.state.error ? (
      <section role="alert">
        {this.state.error}
        <button onClick={() => this.setState({ error: "" })}>Try again</button>
      </section>
    ) : (
      this.props.children
    );
  }
}
export function useDelay(q: string) {
  const [v, setV] = useState(q);
  useEffect(() => {
    const timer = setTimeout(() => setV(q), 190);
    return () => clearTimeout(timer);
  }, [q]);
  return v;
}
function Global({ d }: { d?: ImportResult }) {
  const [value, query] = useState(""),
    q = useDelay(value).toLowerCase().trim(),
    nav = useNavigate(),
    ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const results: [string, string, string][] = [];
  if (d && q) {
    const m = model(d);
    for (const s of [...m.schemas.keys()]
      .filter((s) => s.toLowerCase().includes(q))
      .slice(0, 5))
      results.push([
        "Schemas",
        s,
        "/catalog?" + new URLSearchParams({ schema: s }),
      ]);
    const hits = m.search.search(q);
    for (const { item } of hits
      .filter((x) => x.item.name.toLowerCase().includes(q))
      .slice(0, 6))
      results.push(["Tables", item.name, target(item.id)]);
    for (const { item } of hits) {
      const c = item.columns.find((c) => c.toLowerCase().includes(q));
      if (c)
        results.push(["Columns", c + " · " + item.name, target(item.id, c)]);
      if (results.length >= 18) break;
    }
  }
  return (
    <div
      className="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) query("");
      }}
    >
      <Search />
      <input
        ref={ref}
        placeholder="Search schemas, tables, columns…"
        value={value}
        onChange={(e) => query(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") query("");
          if (e.key === "Enter" && results.length) {
            nav(results[0][2]);
            query("");
          }
        }}
      />
      <kbd>Ctrl K</kbd>
      {value && q && (
        <div className="popup">
          {!results.length &&
            (d ? "No matching metadata" : "Import a file to search")}
          {results.map(([kind, label, url], i) => (
            <div key={i}>
              {results[i - 1]?.[0] !== kind && <strong>{kind}</strong>}
              <Link onClick={() => query("")} to={url}>
                {label}
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
function themeChoice(theme: string) {
  set({ theme });
  persist({ theme });
}
function Preferences() {
  const theme = useApp((s) => s.theme);
  return (
    <>
      <h1>Settings</h1>
      <section>
        <h2>Appearance</h2>
        <select
          aria-label="Theme"
          value={theme}
          onChange={(e) => themeChoice(e.target.value)}
        >
          {["system", "light", "dark"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </section>
      <section>
        <h2>Local storage</h2>
        <p>
          Remove imported metadata, mappings, preferences, offline cache and
          saved diagrams.
        </p>
        <button
          onClick={async () => {
            if (!confirm("Permanently clear all local data?")) return;
            try {
              await clear();
              set({
                data: undefined,
                theme: "system",
                selected: [],
                active: "",
                column: "",
                tabs: [],
                compact: false,
                panel: 28,
                error: "",
              });
              location.hash = "/import";
            } catch {
              set({
                error: "Could not clear storage. Close other tabs and retry.",
              });
            }
          }}
        >
          Clear all local data
        </button>
      </section>
    </>
  );
}
export function Layout() {
  const { data: d, theme, loading, error, compact } = useApp(),
    { pathname: path } = useLocation();
  const [dark, mode] = useState(false);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme:dark)");
    function apply() {
      const value = theme === "dark" || (theme === "system" && media.matches);
      mode(value);
      document.documentElement.classList.toggle("dark", value);
    }
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  const redirect = useNavigate();
  useEffect(() => {
    if (!loading && !d && path === "/") redirect("/import", { replace: true });
  }, [d, loading, path, redirect]);
  const current = !d && path === "/" ? "/import" : path;
  const page = () => {
    if (loading) return <section>Restoring workspace…</section>;
    if (current === "/settings") return <Preferences />;
    if (current === "/import") return <ImportMetadata />;
    if (!d)
      return (
        <section>
          <h2>Import a file to get started</h2>
          <Link to="/import">Import metadata →</Link>
        </section>
      );
    if (path === "/") return <Overview d={d} />;
    if (path === "/compare") return <Compare d={d} />;
    if (path === "/explorer") return <Explorer d={d} />;
    if (path === "/visualizer") return <Visualizer d={d} />;
    if (path === "/columns") return <Columns d={d} />;
    return <Catalog d={d} />;
  };
  return (
    <div className={"shell " + (compact ? "compact" : "")}>
      <aside>
        <div className="brand">
          <div className="logo">
            <Layers3 />
          </div>
          <span>
            GeoSchema<small>Explorer</small>
          </span>
        </div>
        {[links.slice(0, -1), links.slice(-1)].map((group, i) => (
          <nav className={"nav " + (i ? "bottom" : "")} key={i}>
            {!i && <small>WORKSPACE</small>}
            {group.map(([label, url, Icon]) => (
              <NavLink
                key={url}
                title={label}
                aria-label={label}
                className={() => (current === url ? "active" : "link")}
                to={url}
              >
                <Icon />
                <span>{label}</span>
              </NavLink>
            ))}
            {i === 1 && (
              <div className="row muted" style={{ padding: 11 }}>
                {d ? <Database /> : <ShieldCheck />}
                <span style={{ overflowWrap: "anywhere" }}>
                  <small style={{ margin: 0, letterSpacing: 0, fontSize: 12 }}>
                    {d ? (
                      <>
                        {d.fileName}
                        <br />
                        {new Date(d.importedAt).toLocaleString()}
                      </>
                    ) : (
                      "Local processing"
                    )}
                  </small>
                </span>
              </div>
            )}
          </nav>
        ))}
      </aside>
      <div className="workspace">
        <header>
          <button
            className="plain"
            aria-label="Toggle sidebar"
            onClick={() => {
              set({ compact: !compact });
              persist({ compact: !compact });
            }}
          >
            <PanelLeft />
          </button>
          <Global d={d} />
          <Link
            className="primary"
            to="/import?new=1"
            aria-label="Import metadata"
            onClick={() => {
              if (d) window.dispatchEvent(new Event("new-import"));
            }}
          >
            <Upload />
            <span>Import metadata</span>
          </Link>
          <button
            aria-label="Toggle theme"
            className="plain"
            onClick={() => themeChoice(dark ? "light" : "dark")}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </header>
        <main key={path}>
          {error && <div role="alert">{error}</div>}
          <Boundary key={path}>{page()}</Boundary>
        </main>
      </div>
    </div>
  );
}
