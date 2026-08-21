// Shared types for the XLSX stock-input import flow (DashboardPage's
// "Import" button through ImportWizard and its dialogs).

/** The only columns the importer looks for; everything else in the sheet
 * is ignored. Order here drives display order in the mapping dialog. */
export const IMPORT_FIELDS = ["SUPPLIER", "DATE", "TIME", "PRODUCT_NAME", "QTY", "PRICE", "TOTAL"] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

export const IMPORT_FIELD_LABELS: Record<ImportField, string> = {
  SUPPLIER: "Supplier",
  DATE: "Date",
  TIME: "Time",
  PRODUCT_NAME: "Product name",
  QTY: "Qty",
  PRICE: "Price",
  TOTAL: "Total",
};

/** A mapping target of "IGNORE" means the column is dropped -- either the
 * user picked it explicitly or auto-detection couldn't place it. */
export type ColumnTarget = ImportField | "IGNORE";

/** One parsed worksheet, already trimmed to its contentful header row and
 * data rows -- see parseWorkbook.ts's padding-skip logic. Every row in
 * `rows` has exactly `headers.length` cells, positionally aligned. */
export interface ParsedSheet {
  sheetName: string;
  headers: string[];
  rows: unknown[][];
}

/** A single spreadsheet row after column mapping + type coercion, ready to
 * be hashed / grouped / validated. `raw` keeps the original cell values for
 * display in the duplicate-warning dialog. */
export interface MappedImportRow {
  rowNumber: number; // 1-based, among data rows -- shown to the user
  supplier: string | null;
  dateValue: unknown;
  timeValue: unknown;
  productName: string | null;
  qty: number | null;
  price: number | null;
  total: number | null;
}

export interface ResolvedImportRow extends MappedImportRow {
  occurredAt: string; // ISO timestamp, DATE + TIME combined
  hash: string;
}

export interface RowValidationError {
  rowNumber: number;
  message: string;
}
