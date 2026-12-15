# GeoSchema Explorer

Local GIS metadata explorer for Excel and CSV exports. It starts empty. Select a file to inspect its structure in your browser.

## Quick start

Use Node 24 or newer with npm. From the project directory run the following commands. On Windows PowerShell you can use npm.cmd in place of npm.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. The default development URL is http://localhost:5173/. Dependencies are already installed in this workspace.

## Using the app

1. Choose Browse files or drop an XLSX, XLS or CSV. For workbooks, select a worksheet and check the preview. The first row must hold headers. One row describes a table and optionally one geometry column.
2. Map schema_name and table_name to distinct headers. Optional fields are geometry_column, geometry_type, srid, column_details, created_at and updated_at. Matching ignores case, spaces, underscores and hyphens. Remap unfamiliar names with the dropdowns. An existing mapping is recalled for the same header set.
3. Review the import report. Repeated table names within a schema merge into one table. Conflicting column variants remain visible. Export issues to CSV. Invalid dates stay unavailable. Use full ISO timestamps to populate the timeline.
4. Open Overview to filter the catalog from charts. Use Ctrl+K to search globally. In Schema Explorer use / for search, arrows for navigation and Enter to open a table. The inspector includes the original rows and column JSON. Ordinal is the position in the source table, starting at 1. Shift-click headers to sort by more than one field.
5. Open Schema Visualizer to browse all tables grouped by schema. Switch between Same layer, Different layers and All connections. Click a table, then a match in the right panel to trace the pair and see every shared column. Use Fit all to return. The shared-column dropdown limits the diagram to tables containing that name. Column Explorer also has a Visualize link for each shared name.
   The separate Custom canvas supports manual placement, Shift selection, saved layouts and image export. Tables added from the catalog go there. Use the catalog to compare two to six tables.
6. In Schema Visualizer, choose **Select tables** and click tables or check them in the side panel. The layer checkbox toggles all matching tables in its group. Ctrl-click or Command-click on the diagram also toggles individual selections. **Show only selected** isolates a set. **Hide selected** removes tables from the view. **Restore all** brings them back. These choices are temporary and never delete imported rows.
7. **Column report** compares the selected tables, or all tables matching the visible dataset filters if nothing is selected. It compares every column in those tables regardless of the connection mode. Expand a row to inspect each definition. Similar spelling ignores case, spaces, underscores and hyphens. CSV contains filtered details. Excel adds a summary, column groups and an inventory of the included tables.
8. Use Settings for theme preferences and permanent removal of local data. To replace the dataset, start another import and confirm.

Column details may be a JSON array, a name-keyed object or double-encoded JSON. For example

```json
[{"column_name":"identifier","data_type":"integer","ordinal_position":1,"is_nullable":"NO"}]
```

Additional keys are preserved. A resolvable foreign_key string of the form schema.table.column or an object containing schema, table and optionally column can create an edge. Name similarity alone cannot.

## Checks and TEST DATA

```sh
npm run fixtures
npm run typecheck
npm run lint
npm run test
npm run build
npm run preview
```

Generated files in tests/fixtures are synthetic TEST DATA only. The app never imports them. With preview running at localhost port 4173, run `node scripts/browser.mjs` in a second terminal with Google Chrome installed. The optional `node scripts/real.mjs data-1797246143556.csv` checks the supplied CSV against independently counted totals. It uses a fresh temporary browser profile. The source CSV is excluded from Git.

## Privacy and deployment

Processing, search, exports and persistence run in the browser. No credentials, database connections, analytics, remote fonts or metadata uploads. Browser storage is local to the origin and browser profile. Use a dedicated origin for sensitive files. The development and preview ports have separate storage.

Deploy only dist/ to a static HTTPS host. Use localhost for local offline testing. Vite base is ./ for relative paths. For a specific subpath you can set base to /geoschema/ in vite.config.ts and rebuild. Serve sw.js with revalidation enabled. After the first successful service worker installation the production app can reload offline. Development mode requires Vite. Clearing data deletes the offline cache. Set VITE_WARN_MB before building to change the 50 MB file warning.

## Known limitations

- A layer in the grouped diagram means a database schema. Shared names are case-sensitive and do not prove foreign keys or matching data. Above 80 pairs the overview summarizes links by default. Draw every pair renders the full set. Above 500 tables, pairs and totals in this view cover the current page. The individual shared-column list pages through all matches.

- The supplied CSV has time fragments instead of complete dates. All 692 values are flagged. Export complete timestamps from the source to enable date calculations.
- The raw view preserves worksheet values and original JSON text, not workbook styles, formulas or the source file bytes. Other non-UTF-8 encodings may require conversion. Unknown CRS codes stay unidentified.
- Browser storage quotas and image size limits vary. Canvas export scales large diagrams down. Shared-attribute mode shows representative connections per group. Charts cap visible bars at 20 with additional values in their scrollable legends.
- Tests cover desktop Chrome. Other browsers, assistive technologies, unusual workbooks and all possible foreign-key formats have not been exhaustively verified. See VERIFICATION.md for coverage.
