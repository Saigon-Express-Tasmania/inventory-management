export interface ParseEmailRequest {
  raw_text: string;
  warehouse_id: string;
  branch_id?: string;
  type: "input" | "output";
}

/** One line item as extracted by either the rule engine or the LLM, before
 * it has been resolved against the items catalog. */
export interface ParsedLineCandidate {
  raw_line_text: string;
  item_name_guess: string;
  sku_guess?: string;
  quantity: number;
  unit: string;
  /** Confidence of the extraction step itself (pattern match or LLM's own estimate), 0-1. */
  confidence: number;
}

export interface RuleParseResult {
  /** True only if every non-empty input line matched a known pattern. */
  fullCoverage: boolean;
  lines: ParsedLineCandidate[];
}

export interface LlmParseLine {
  raw_line_text: string;
  item_name_guess: string;
  sku_guess?: string;
  quantity: number;
  unit: string;
  confidence: number;
}

export interface LlmParseResult {
  lines: LlmParseLine[];
  overall_confidence: number;
}

export interface ItemCatalogEntry {
  id: string;
  sku: string;
  name: string;
  unit: string;
}

/** A parsed line after fuzzy-matching against the items catalog. */
export interface MatchedLine extends ParsedLineCandidate {
  matched_item_id: string | null;
  match_confidence: number;
}

export type ParseMethod = "rule_based" | "llm" | "hybrid";
