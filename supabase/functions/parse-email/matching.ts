import type { ItemCatalogEntry, MatchedLine, ParsedLineCandidate } from "./types.ts";

/**
 * Dice coefficient over character bigrams -- a lightweight, dependency-free
 * approximation of the pg_trgm similarity() used by the database's
 * match_item_by_name() function (see supabase/migrations/
 * 20260815090015_match_item_by_name.sql). Kept in sync conceptually, not
 * literally: this runs once per catalog entry in-process, so no per-line
 * RPC round-trip is needed while parsing an email with many lines.
 */
export function bigramSimilarity(a: string, b: string): number {
  const bigrams = (s: string): Map<string, number> => {
    const norm = s.toLowerCase().trim();
    const counts = new Map<string, number>();
    for (let i = 0; i < norm.length - 1; i++) {
      const gram = norm.slice(i, i + 2);
      counts.set(gram, (counts.get(gram) ?? 0) + 1);
    }
    return counts;
  };

  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return 1;

  const gramsA = bigrams(a);
  const gramsB = bigrams(b);
  let intersection = 0;
  for (const [gram, countA] of gramsA) {
    const countB = gramsB.get(gram);
    if (countB) intersection += Math.min(countA, countB);
  }
  const totalA = [...gramsA.values()].reduce((sum, c) => sum + c, 0);
  const totalB = [...gramsB.values()].reduce((sum, c) => sum + c, 0);
  if (totalA + totalB === 0) return 0;
  return (2 * intersection) / (totalA + totalB);
}

function matchOne(
  candidate: Pick<ParsedLineCandidate, "item_name_guess" | "sku_guess">,
  catalog: ItemCatalogEntry[],
): { item_id: string | null; score: number } {
  if (candidate.sku_guess) {
    const exact = catalog.find(
      (i) => i.sku.toLowerCase() === candidate.sku_guess!.toLowerCase(),
    );
    if (exact) return { item_id: exact.id, score: 1 };
  }

  let best: { item_id: string | null; score: number } = { item_id: null, score: 0 };
  for (const item of catalog) {
    const score = bigramSimilarity(candidate.item_name_guess, item.name);
    if (score > best.score) {
      best = { item_id: item.id, score };
    }
  }
  return best;
}

/** Minimum similarity score to treat a fuzzy match as confident enough to
 * pre-fill (the reviewer can always override it before committing). */
export const MATCH_CONFIDENCE_THRESHOLD = 0.5;

export function matchLinesToCatalog(
  candidates: ParsedLineCandidate[],
  catalog: ItemCatalogEntry[],
): MatchedLine[] {
  return candidates.map((candidate) => {
    if (candidate.quantity <= 0) {
      return { ...candidate, matched_item_id: null, match_confidence: 0 };
    }
    const { item_id, score } = matchOne(candidate, catalog);
    return {
      ...candidate,
      matched_item_id: score >= MATCH_CONFIDENCE_THRESHOLD ? item_id : null,
      match_confidence: score,
    };
  });
}
