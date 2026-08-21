// Hand-written domain types mirroring supabase/migrations/*.sql. These are
// the shapes app code should import; database.types.ts (generated) is the
// lower-level source of truth for Supabase client typing.

import type {
  AppRole,
  DraftStatus,
  ParseMethod,
  TransactionSource,
  TransactionStatus,
  TransactionType,
} from "./enums";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  role: AppRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  address: string | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  address: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserWarehouseAccess {
  user_id: string;
  warehouse_id: string;
  granted_by: string | null;
  granted_at: string;
}

export interface Item {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  unit: string;
  category: string | null;
  reorder_point: number;
  reorder_qty: number;
  unit_cost: number | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StockLevel {
  warehouse_id: string;
  item_id: string;
  quantity_on_hand: number;
  updated_at: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  source: TransactionSource;
  warehouse_id: string;
  branch_id: string | null;
  supplier_name: string | null;
  occurred_at: string;
  notes: string | null;
  draft_id: string | null;
  created_by: string;
  voided_by: string | null;
  voided_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TransactionLine {
  id: string;
  transaction_id: string;
  item_id: string;
  quantity: number;
  unit: string;
  /** Per-line receiving price, only populated by the XLSX import path. */
  unit_price: number | null;
  line_total: number | null;
  /** Set only by the XLSX import path; see 20260815090037_transaction_lines_import_fields.sql. */
  import_row_hash: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuantityOverrideAuditLog {
  id: string;
  transaction_line_id: string;
  transaction_id: string;
  previous_quantity: number;
  new_quantity: number;
  reason: string;
  changed_by: string;
  changed_at: string;
}

export interface ParsedEmailDraft {
  id: string;
  warehouse_id: string;
  branch_id: string | null;
  type: TransactionType;
  raw_text: string;
  parse_method: ParseMethod;
  confidence: number | null;
  status: DraftStatus;
  committed_transaction_id: string | null;
  created_by: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ParsedEmailDraftLine {
  id: string;
  draft_id: string;
  line_index: number;
  raw_line_text: string;
  matched_item_id: string | null;
  match_confidence: number | null;
  parsed_quantity: number | null;
  parsed_unit: string | null;
  needs_manual_mapping: boolean;
  created_at: string;
  updated_at: string;
}
