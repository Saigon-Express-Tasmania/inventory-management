// TypeScript mirrors of the Postgres enums defined in
// supabase/migrations/20260815090002_enums.sql. Kept as const arrays (not
// just union types) so the values are also usable at runtime -- e.g. to
// populate a <Select> of transaction types.

export const APP_ROLES = ["admin", "staff"] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const TRANSACTION_TYPES = ["input", "output", "adjustment"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const TRANSACTION_STATUSES = ["posted", "void"] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export const TRANSACTION_SOURCES = ["manual", "email_parsed"] as const;
export type TransactionSource = (typeof TRANSACTION_SOURCES)[number];

export const DRAFT_STATUSES = ["pending_review", "committed", "discarded"] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];

export const PARSE_METHODS = ["rule_based", "llm", "hybrid"] as const;
export type ParseMethod = (typeof PARSE_METHODS)[number];
