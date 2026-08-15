// localStorage (web) / AsyncStorage (mobile) key for the currently-selected
// warehouse, shared so both apps' WarehouseContext use the same key shape.
export const SELECTED_WAREHOUSE_STORAGE_KEY = "inventory.selectedWarehouseId";

// Below this fuzzy-match score, an email-parsed line is left unmatched and
// flagged needs_manual_mapping = true rather than auto-filled with a guess.
// Mirrors MATCH_CONFIDENCE_THRESHOLD in supabase/functions/parse-email/matching.ts.
export const ITEM_MATCH_CONFIDENCE_THRESHOLD = 0.5;
