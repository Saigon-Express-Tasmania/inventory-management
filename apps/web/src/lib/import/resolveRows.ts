import { combineDateAndTime, parseDateCell, parseTimeCell } from "./dateTime";
import { hashImportRow } from "./rowHash";
import type { ColumnTarget, ImportField, ParsedSheet, ResolvedImportRow, RowValidationError } from "./types";

function toFiniteNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  // Strips currency symbols, thousands separators, and stray whitespace
  // (e.g. "$1,200.50", "1 200,00") so a formatted PRICE/TOTAL/QTY cell
  // doesn't silently collapse to null -- which previously left rows
  // differing only by price/total hashing identically (see
  // partitionDuplicateRows below).
  const cleaned = String(value).trim().replace(/[^0-9.\-]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Applies a confirmed column mapping to a sheet's raw rows: coerces types,
 * combines DATE + TIME into one timestamp, and hashes each row for the
 * duplicate pre-check. Rows missing a product name or a valid positive qty
 * are reported as errors and excluded rather than blocking the rest of the
 * import.
 */
export async function mapAndHashRows(
  sheet: ParsedSheet,
  mapping: ColumnTarget[],
): Promise<{ rows: ResolvedImportRow[]; errors: RowValidationError[] }> {
  const colIndexByField = new Map<ImportField, number>();
  mapping.forEach((target, index) => {
    if (target !== "IGNORE") colIndexByField.set(target, index);
  });

  function cell(row: unknown[], field: ImportField): unknown {
    const index = colIndexByField.get(field);
    return index === undefined ? null : (row[index] ?? null);
  }

  const rows: ResolvedImportRow[] = [];
  const errors: RowValidationError[] = [];

  for (const [i, row] of sheet.rows.entries()) {
    const rowNumber = i + 1;

    const productNameRaw = cell(row, "PRODUCT_NAME");
    const productName = productNameRaw != null ? String(productNameRaw).trim() : "";
    if (!productName) {
      errors.push({ rowNumber, message: "Missing product name." });
      continue;
    }

    const qty = toFiniteNumberOrNull(cell(row, "QTY"));
    if (qty === null || qty <= 0) {
      errors.push({ rowNumber, message: "Missing or invalid quantity." });
      continue;
    }

    const supplierRaw = cell(row, "SUPPLIER");
    const supplier = supplierRaw != null && String(supplierRaw).trim() !== "" ? String(supplierRaw).trim() : null;
    const price = toFiniteNumberOrNull(cell(row, "PRICE"));
    const total = toFiniteNumberOrNull(cell(row, "TOTAL"));

    const dateValue = cell(row, "DATE");
    const timeValue = cell(row, "TIME");
    const occurredAt = combineDateAndTime(parseDateCell(dateValue), parseTimeCell(timeValue));

    const hash = await hashImportRow({ supplier, productName, occurredAt, qty, price, total });

    rows.push({
      rowNumber,
      supplier,
      dateValue,
      timeValue,
      productName,
      qty,
      price,
      total,
      occurredAt,
      hash,
    });
  }

  return { rows, errors };
}

/**
 * Splits resolved rows into "keep" and "duplicate" by hash, checking both
 * against hashes already in the database *and* against each other. Without
 * the second check, two rows that legitimately hash the same within one
 * file (e.g. the same product received twice on one invoice, at an
 * identical qty/price/total) would both sail past the DB pre-check -- since
 * neither exists in the database yet -- and then collide with each other
 * on transaction_lines_import_row_hash_idx when inserted together. Only the
 * first occurrence of a given hash is kept; later ones are reported as
 * duplicates alongside true cross-upload repeats.
 */
export function partitionDuplicateRows(
  rows: ResolvedImportRow[],
  existingHashes: Set<string>,
): { keep: ResolvedImportRow[]; duplicates: ResolvedImportRow[] } {
  const seen = new Set<string>();
  const keep: ResolvedImportRow[] = [];
  const duplicates: ResolvedImportRow[] = [];

  for (const row of rows) {
    if (existingHashes.has(row.hash) || seen.has(row.hash)) {
      duplicates.push(row);
    } else {
      seen.add(row.hash);
      keep.push(row);
    }
  }

  return { keep, duplicates };
}
