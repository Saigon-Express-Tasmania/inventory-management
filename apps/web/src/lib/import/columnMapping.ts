import { IMPORT_FIELDS, type ColumnTarget, type ImportField } from "./types";

const HEADER_ALIASES: Record<ImportField, string[]> = {
  SUPPLIER: ["supplier", "suppliers", "vendor", "vendor name", "supplier name"],
  DATE: ["date", "order date", "delivery date", "received date"],
  TIME: ["time", "order time", "delivery time", "received time"],
  PRODUCT_NAME: ["product name", "product", "item name", "item", "description"],
  QTY: ["qty", "quantity", "qty."],
  PRICE: ["price", "unit price", "unit cost", "cost"],
  TOTAL: ["total", "amount", "total amount", "total cost", "total price"],
};

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/\s+/g, " ");
}

function matchByAlias(header: string): ImportField | null {
  const normalized = normalizeHeader(header);
  for (const field of IMPORT_FIELDS) {
    if (HEADER_ALIASES[field].includes(normalized)) return field;
  }
  return null;
}

const TIME_STRING_RE = /^\d{1,2}:\d{2}(:\d{2})?\s*(am|pm)?$/i;

function looksLikeDate(value: unknown): boolean {
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  if (typeof value === "string") {
    return /\d{1,4}[-/]\d{1,2}[-/]\d{1,4}/.test(value) && !Number.isNaN(Date.parse(value));
  }
  return false;
}

function looksLikeTime(value: unknown): boolean {
  if (value instanceof Date) {
    // Excel time-only cells parse (with cellDates) to a Date on the
    // 1899-12-31 epoch day -- distinguishes a TIME column from a real DATE
    // column, both of which arrive here as Date instances.
    return value.getFullYear() === 1899;
  }
  if (typeof value === "string") return TIME_STRING_RE.test(value.trim());
  return false;
}

function sampleColumn(rows: unknown[][], colIndex: number, limit = 10): unknown[] {
  const values: unknown[] = [];
  for (const row of rows) {
    const value = row[colIndex];
    if (value !== null && value !== undefined && value !== "") values.push(value);
    if (values.length >= limit) break;
  }
  return values;
}

/**
 * First-pass guess at which spreadsheet column holds which target field.
 * The mapping dialog seeds its dropdowns from this and lets the user
 * correct it -- this never has to be perfect. Header-text alias matches
 * win first; unlabeled/unrecognized headers fall back to sniffing a
 * handful of sample values per column.
 */
export function guessColumnMapping(headers: string[], rows: unknown[][]): ColumnTarget[] {
  const mapping: ColumnTarget[] = headers.map(() => "IGNORE");
  const claimed = new Set<ImportField>();

  headers.forEach((header, index) => {
    const aliasMatch = matchByAlias(header);
    if (aliasMatch && !claimed.has(aliasMatch)) {
      mapping[index] = aliasMatch;
      claimed.add(aliasMatch);
    }
  });

  const numericFieldOrder: ImportField[] = ["QTY", "PRICE", "TOTAL"];

  headers.forEach((_, index) => {
    if (mapping[index] !== "IGNORE") return;
    const sample = sampleColumn(rows, index);
    if (sample.length === 0) return;

    if (!claimed.has("DATE") && sample.every(looksLikeDate) && !sample.every(looksLikeTime)) {
      mapping[index] = "DATE";
      claimed.add("DATE");
      return;
    }
    if (!claimed.has("TIME") && sample.every(looksLikeTime)) {
      mapping[index] = "TIME";
      claimed.add("TIME");
      return;
    }
    if (sample.every((value) => typeof value === "number")) {
      const nextNumericField = numericFieldOrder.find((field) => !claimed.has(field));
      if (nextNumericField) {
        mapping[index] = nextNumericField;
        claimed.add(nextNumericField);
        return;
      }
    }
    if (sample.every((value) => typeof value === "string")) {
      if (!claimed.has("SUPPLIER")) {
        // Heuristic: supplier names repeat across rows far more than
        // product names do, so a lower ratio of distinct values among the
        // sample reads as "supplier" rather than "product name".
        const distinctRatio = new Set(sample.map(String)).size / sample.length;
        if (distinctRatio < 0.7) {
          mapping[index] = "SUPPLIER";
          claimed.add("SUPPLIER");
          return;
        }
      }
      if (!claimed.has("PRODUCT_NAME")) {
        mapping[index] = "PRODUCT_NAME";
        claimed.add("PRODUCT_NAME");
      }
    }
  });

  return mapping;
}
