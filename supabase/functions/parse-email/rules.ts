import type { ParsedLineCandidate, RuleParseResult } from "./types.ts";

const DEFAULT_UNIT = "each";

type LineMatcher = (line: string) => Omit<ParsedLineCandidate, "raw_line_text" | "confidence"> | null;

// SKU-prefixed: "[SKU-1234] Chicken breast qty: 20 kg"
const matchSkuPrefixed: LineMatcher = (line) => {
  const m = line.match(
    /^\[?(?<sku>[A-Za-z0-9_-]+)\]?\s*[:-]?\s*(?<name>.+?)\s+(?:qty|quantity)\s*[:=]?\s*(?<qty>\d+(?:\.\d+)?)\s*(?<unit>[A-Za-z]+)?$/i,
  );
  if (!m?.groups) return null;
  return {
    item_name_guess: m.groups.name.trim(),
    sku_guess: m.groups.sku.trim(),
    quantity: Number(m.groups.qty),
    unit: m.groups.unit?.trim() ?? DEFAULT_UNIT,
  };
};

// Tabular (pasted from a spreadsheet): "Chicken breast\t20\tkg" or
// "Chicken breast    20    kg" (2+ spaces as a column separator).
const matchTabular: LineMatcher = (line) => {
  const parts = line.split(/\t|\s{2,}/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 3) return null;

  const qtyIndex = parts.findIndex((p) => /^\d+(\.\d+)?$/.test(p));
  if (qtyIndex === -1 || qtyIndex === 0) return null;

  const name = parts.slice(0, qtyIndex).join(" ");
  const unit = parts[qtyIndex + 1]?.trim() ?? DEFAULT_UNIT;

  return {
    item_name_guess: name,
    quantity: Number(parts[qtyIndex]),
    unit,
  };
};

// "Chicken breast x20 kg" / "Chicken breast x20"
const matchQtySuffixX: LineMatcher = (line) => {
  const m = line.match(/^(?<name>.+?)\s*[xX]\s*(?<qty>\d+(?:\.\d+)?)\s*(?<unit>[A-Za-z]+)?$/);
  if (!m?.groups) return null;
  return {
    item_name_guess: m.groups.name.trim(),
    quantity: Number(m.groups.qty),
    unit: m.groups.unit?.trim() ?? DEFAULT_UNIT,
  };
};

// "Romaine lettuce - 5 box" / "Romaine lettuce - 5box"
const matchQtySuffixDash: LineMatcher = (line) => {
  const m = line.match(/^(?<name>.+?)\s*-\s*(?<qty>\d+(?:\.\d+)?)\s*(?<unit>[A-Za-z]+)?$/);
  if (!m?.groups) return null;
  return {
    item_name_guess: m.groups.name.trim(),
    quantity: Number(m.groups.qty),
    unit: m.groups.unit?.trim() ?? DEFAULT_UNIT,
  };
};

// "5 boxes Romaine lettuce" (quantity-first orders)
const matchQtyFirst: LineMatcher = (line) => {
  const m = line.match(/^(?<qty>\d+(?:\.\d+)?)\s*(?<unit>[A-Za-z]+)\s+(?<name>.+)$/);
  if (!m?.groups) return null;
  return {
    item_name_guess: m.groups.name.trim(),
    quantity: Number(m.groups.qty),
    unit: m.groups.unit.trim(),
  };
};

// Priority order: most specific/least ambiguous pattern first.
const MATCHERS: LineMatcher[] = [
  matchSkuPrefixed,
  matchTabular,
  matchQtySuffixX,
  matchQtySuffixDash,
  matchQtyFirst,
];

/**
 * Deterministic first pass over the pasted email body. Returns one
 * candidate per non-empty line -- unmatched lines are still returned (with
 * confidence 0) so the caller can see exactly what didn't parse and decide
 * whether to fall back to the LLM.
 */
export function parseWithRules(rawText: string): RuleParseResult {
  const lines = rawText
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  let matchedCount = 0;

  const candidates: ParsedLineCandidate[] = lines.map((line) => {
    for (const matcher of MATCHERS) {
      const result = matcher(line);
      if (result && result.quantity > 0) {
        matchedCount += 1;
        return { ...result, raw_line_text: line, confidence: 1 };
      }
    }
    return {
      raw_line_text: line,
      item_name_guess: line,
      quantity: 0,
      unit: DEFAULT_UNIT,
      confidence: 0,
    };
  });

  return {
    fullCoverage: lines.length > 0 && matchedCount === lines.length,
    lines: candidates,
  };
}
