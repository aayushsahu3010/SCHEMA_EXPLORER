export type Dict = Record<string, unknown>;
export type Mapping = Record<string, string>;
export interface RawRow {
  rowIndex: number;
  sheetName: string;
  cells: Dict;
}
export interface ColumnInfo {
  name: string;
  dataType: string | null;
  properties: Dict;
  sourceKeys: { name: string; type?: string };
  isGeometry: boolean;
  target?: string;
}
export interface GeometryInfo {
  columnName: string | null;
  geometryType: string | null;
  original: string;
  srid: number | null;
  sourceRowIndexes: number[];
}
export interface ImportIssue {
  severity: "error" | "warning" | "info";
  code: string;
  message: string;
  sheetName: string;
  rowIndex: number;
  field: string;
  id?: string;
}
export interface TableInfo {
  id: string;
  schemaName: string;
  tableName: string;
  geometries: GeometryInfo[];
  columns: ColumnInfo[];
  isSpatial: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  rawRows: RawRow[];
  rawColumnDetails: string[];
  warnings: ImportIssue[];
}
export interface SchemaInfo {
  name: string;
  tableIds: string[];
}
export interface ImportResult {
  fileName: string;
  importedAt: string;
  sheetName: string;
  headerMapping: Mapping;
  totals: Record<string, number>;
  issues: ImportIssue[];
  raw: RawRow[];
  tables: TableInfo[];
}
export interface Sheet {
  name: string;
  headers: string[];
  count: number;
  preview: unknown[][];
  mapping: Mapping;
}
