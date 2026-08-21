import * as XLSX from "xlsx";
import type { ParsedSheet } from "./types";

function isBlankCell(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === "string" && value.trim() === "");
}

/** Scores a row by how many cells look like plausible header labels: short,
 * non-numeric text. Only used to pick the most likely header row among
 * leading padding rows -- exact field recognition happens later in
 * columnMapping.ts, which the user can also override. */
function headerLikeScore(row: unknown[]): number {
  let score = 0;
  for (const cell of row) {
    if (
      typeof cell === "string" &&
      cell.trim().length > 0 &&
      cell.trim().length <= 40 &&
      !/^-?\d+(\.\d+)?$/.test(cell.trim())
    ) {
      score++;
    }
  }
  return score;
}

function findHeaderRowIndex(aoa: unknown[][]): number {
  const scanLimit = Math.min(aoa.length, 25);
  let bestIndex = -1;
  let bestScore = 0;
  for (let i = 0; i < scanLimit; i++) {
    const row = aoa[i];
    if (!row) continue;
    const nonBlankCount = row.filter((cell) => !isBlankCell(cell)).length;
    if (nonBlankCount < 2) continue; // skip near-empty padding rows
    const score = headerLikeScore(row);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }
  if (bestIndex !== -1) return bestIndex;
  // Nothing scored as header-like -- fall back to the first row with at
  // least 2 non-blank cells, whatever it looks like. The mapping dialog
  // still lets the user assign columns manually from there.
  for (let i = 0; i < aoa.length; i++) {
    const row = aoa[i];
    if (row && row.filter((cell) => !isBlankCell(cell)).length >= 2) return i;
  }
  return -1;
}

/**
 * Parses every sheet in an uploaded workbook into a padding-free
 * {headers, rows} shape: leading blank rows/columns before the real header
 * row are skipped, columns with no header label are dropped, and every
 * data row (including trailing ones -- sheet_to_json's default range
 * handling already covers the sheet's full used range) is kept, positionally
 * aligned to `headers`.
 */
export function parseWorkbook(buffer: ArrayBuffer): ParsedSheet[] {
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const sheets: ParsedSheet[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const aoa = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: null,
      blankrows: false,
    }) as unknown[][];
    if (aoa.length === 0) continue;

    const headerRowIndex = findHeaderRowIndex(aoa);
    if (headerRowIndex === -1) continue;

    const headerRow = aoa[headerRowIndex] ?? [];
    const contentfulColumns: number[] = [];
    headerRow.forEach((cell, colIndex) => {
      if (!isBlankCell(cell)) contentfulColumns.push(colIndex);
    });
    if (contentfulColumns.length === 0) continue;

    const headers = contentfulColumns.map((colIndex) => String(headerRow[colIndex]).trim());

    const rows: unknown[][] = [];
    for (let r = headerRowIndex + 1; r < aoa.length; r++) {
      const rawRow = aoa[r];
      if (!rawRow) continue;
      const values = contentfulColumns.map((colIndex) => rawRow[colIndex] ?? null);
      if (values.every(isBlankCell)) continue; // blank row inside the data region
      rows.push(values);
    }

    sheets.push({ sheetName, headers, rows });
  }

  return sheets;
}
