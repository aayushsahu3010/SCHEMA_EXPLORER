# Acceptance report

Development and production preview were exercised locally on Windows. The production workflow uses Playwright with installed Chrome and a fresh profile. Timings are observations from one machine. TEST DATA lives in tests/fixtures. The supplied CSV stays outside version control.

| # | Result | Evidence |
|---|---|---|
| 1 | Pass | Browser imported XLS, XLSX and CSV via file input and DataTransfer drops. |
| 2 | Pass | Multi-sheet fixture selected sheet 2, previewed ten rows and imported ten tables. |
| 3 | Pass | Remapped namespace_custom and relation_custom in CSV. |
| 4 | Pass | Independent CSV count and browser both returned 5 schemas, 346 tables, 9,014 columns and 342 spatial tables. No skipped rows. |
| 5 | Pass | Unit test asserts two geometry entries on one merged table and preserves a conflicting definition. |
| 6 | Pass | Edge fixture yielded five tables despite malformed JSON. The parser reported the invalid row. |
| 7 | Pass | Two rows skipped, one blank. Tests assert missing-field, SRID and date issues. Supplied file produced 692 date warnings and no JSON warnings. |
| 8 | Pass | Fuse tests plus global Enter, catalog column search and highlighted tree search. |
| 9 | Pass | Opened Overview, Columns, Spatial and Raw Metadata. Checked missing values in the malformed record. |
| 10 | Pass | Unknown properties preserved by parser, displayed as dynamic fields and in the expandable raw tree. |
| 11 | Pass | Fixture statistics checked independently. Browser clicked a schema bar and cleared its catalog filter. |
| 12 | Pass | Browser exercised node picker, catalog additions, drag, pan, zoom, fit, minimap presence, fullscreen, layouts, search, save, restore and removal. PNG and SVG downloads were nonempty. |
| 13 | Pass | No edges for two tables sharing names alone. Explicit FK fixture rendered an edge. Unresolved FK produced a warning. |
| 14 | Pass | Comparison showed common, unique and conflicting types for the first two fixture tables. |
| 15 | Pass | Reload restored metadata, changed panel width, dark theme and saved nodes. |
| 16 | Pass | Replaced datasets, downloaded XLSX and images, cleared data. Browser reported no IndexedDB databases, no caches and zero localStorage entries. |
| 17 | Pass | 2,000 tables and 60,000 columns. File selection through first column rendering took 1.70 s, reload to visible column rows took 0.54 s. No frame-rate trace recorded. |
| 18 | Pass | Disabled browser networking, reloaded the inspector, navigated to catalog and exported XLSX. |
| 19 | Pass | Chrome request events monitored throughout. No off-origin requests, queries or non-GET transfers observed. |
| 20 | Pass | npm run typecheck, npm run lint, npm run test (9 passed), npm run build all exited successfully. Vite reports nonfatal dependency directive warnings. |
| 21 | Partial | No console errors in successful browser runs. Representative workflows exercised. Every possible control, keyboard path and platform combination has not been audited. |

## Reproduction

Run npm run build and npm run preview. From another terminal run node scripts/browser.mjs and, with the local source available, node scripts/real.mjs data-1797246143556.csv. The latter checks counts, navigation and reload without printing cell contents. The development URL uses port 5173 and the production preview uses port 4173.

## Follow-up

Export the original metadata with complete ISO dates for timestamp-based charts. Check visually that the Windows-1252 interpretation of row 254 matches the source system. An explicit UTF-8 re-export would remove encoding ambiguity. Additional cross-browser and keyboard testing would improve coverage.
