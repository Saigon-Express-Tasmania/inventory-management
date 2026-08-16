import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import type { TransactionStatus, TransactionType } from "../domain/enums";
import type { Branch, Item, StockLevel, Warehouse } from "../domain/types";

/**
 * Plain async wrappers around items/warehouses/stock_levels/transactions --
 * same shape as profile/api.ts (not React hooks) so both apps/web and
 * apps/mobile can call these identically.
 *
 * stock_levels has no insert/update/delete grant for `authenticated` (see
 * supabase/migrations/20260815090017_stock_levels_rls.sql) -- it's only
 * ever written by the apply_stock_delta trigger on transaction_lines. So
 * the only way to change stock from a client is createStockTransaction(),
 * never a direct update to stock_levels.
 */
export interface InventoryOverview {
  items: Item[];
  warehouses: Warehouse[];
  stockLevels: StockLevel[];
}

export async function fetchInventoryOverview(
  supabase: SupabaseClient<Database>,
): Promise<InventoryOverview> {
  const [itemsRes, warehousesRes, stockRes] = await Promise.all([
    supabase.from("items").select("*").eq("is_active", true).order("sku"),
    supabase.from("warehouses").select("*").eq("is_active", true).order("name"),
    supabase.from("stock_levels").select("*"),
  ]);

  if (itemsRes.error) throw itemsRes.error;
  if (warehousesRes.error) throw warehousesRes.error;
  if (stockRes.error) throw stockRes.error;

  return {
    items: itemsRes.data as unknown as Item[],
    warehouses: warehousesRes.data as unknown as Warehouse[],
    stockLevels: stockRes.data as unknown as StockLevel[],
  };
}

export interface CreateStockTransactionParams {
  /** 'output' (dispatch-to-branch) is intentionally not offered here -- this
   * app's dashboard only exposes receiving (input) and generic write-offs/
   * corrections (adjustment); dispatch is out of scope for this action. */
  type: "input" | "adjustment";
  warehouseId: string;
  itemId: string;
  quantity: number;
  unit: string;
  supplierName?: string;
  notes?: string;
}

export async function createStockTransaction(
  supabase: SupabaseClient<Database>,
  params: CreateStockTransactionParams,
): Promise<void> {
  // `as never`: database.types.ts is still the generated-placeholder stub
  // (see profile/api.ts for the same pattern) until `npm run types:generate`
  // runs against a live DB.
  const { data: transaction, error: transactionError } = await supabase
    .from("transactions")
    .insert({
      type: params.type,
      warehouse_id: params.warehouseId,
      supplier_name: params.supplierName ?? null,
      notes: params.notes ?? null,
    } as never)
    .select("id")
    .single();

  if (transactionError) throw transactionError;

  const transactionId = (transaction as unknown as { id: string }).id;

  const { error: lineError } = await supabase.from("transaction_lines").insert({
    transaction_id: transactionId,
    item_id: params.itemId,
    quantity: params.quantity,
    unit: params.unit,
  } as never);

  if (lineError) throw lineError;
}

/**
 * Item/warehouse options for the Transactions page's filter dropdowns.
 * Deliberately not filtered to is_active (unlike fetchInventoryOverview,
 * which only cares about "what can I act on today") -- a historical
 * transaction log shouldn't hide filter options for items/warehouses that
 * have past transactions but were later deactivated.
 */
export interface FilterOptions {
  items: Item[];
  warehouses: Warehouse[];
}

export async function fetchFilterOptions(supabase: SupabaseClient<Database>): Promise<FilterOptions> {
  const [itemsRes, warehousesRes] = await Promise.all([
    supabase.from("items").select("*").order("sku"),
    supabase.from("warehouses").select("*").order("name"),
  ]);

  if (itemsRes.error) throw itemsRes.error;
  if (warehousesRes.error) throw warehousesRes.error;

  return {
    items: itemsRes.data as unknown as Item[],
    warehouses: warehousesRes.data as unknown as Warehouse[],
  };
}

/** One row per transaction_line, joined up to its parent transaction, item,
 * warehouse, and (for output transactions) branch -- the natural row unit
 * for a page that filters "by item" and "by item + warehouse", since a
 * single transaction can cover multiple items. */
export interface TransactionLineRow {
  id: string;
  quantity: number;
  unit: string;
  item: { id: string; sku: string; name: string };
  transaction: {
    id: string;
    type: TransactionType;
    status: TransactionStatus;
    occurred_at: string;
    notes: string | null;
    supplier_name: string | null;
    warehouse: { id: string; name: string };
    branch: { id: string; name: string } | null;
  };
}

export interface FetchTransactionLinesParams {
  warehouseId?: string;
  itemId?: string;
  /** yyyy-mm-dd (inclusive) */
  dateFrom?: string;
  /** yyyy-mm-dd (inclusive) */
  dateTo?: string;
  /** 1-based */
  page: number;
  perPage: number;
}

export interface TransactionLinesPage {
  rows: TransactionLineRow[];
  totalCount: number;
}

export async function fetchTransactionLines(
  supabase: SupabaseClient<Database>,
  params: FetchTransactionLinesParams,
): Promise<TransactionLinesPage> {
  // `!inner` on the transaction embed is required for the
  // `.eq("transaction.warehouse_id", ...)`-style embedded filters below to
  // actually restrict rows -- a left join can't filter the parent this way.
  let query = supabase
    .from("transaction_lines")
    .select(
      `id, quantity, unit,
       item:items ( id, sku, name ),
       transaction:transactions!inner (
         id, type, status, occurred_at, notes, supplier_name,
         warehouse:warehouses ( id, name ),
         branch:branches ( id, name )
       )`,
      { count: "exact" },
    )
    .order("occurred_at", { ascending: false, referencedTable: "transaction" })
    .range((params.page - 1) * params.perPage, params.page * params.perPage - 1);

  if (params.itemId) query = query.eq("item_id", params.itemId);
  if (params.warehouseId) query = query.eq("transaction.warehouse_id", params.warehouseId);
  if (params.dateFrom) query = query.gte("transaction.occurred_at", params.dateFrom);
  if (params.dateTo) query = query.lte("transaction.occurred_at", `${params.dateTo}T23:59:59`);

  const { data, error, count } = await query;
  if (error) throw error;

  return {
    rows: data as unknown as TransactionLineRow[],
    totalCount: count ?? 0,
  };
}

/** Paginated item catalog for the Products page -- separate from
 * fetchInventoryOverview/fetchFilterOptions, which intentionally fetch the
 * *entire* catalog for the Dashboard table and Transactions filter
 * dropdowns; a catalog-management page is the one place that needs to scale
 * with a large SKU count. */
export interface ItemsPage {
  rows: Item[];
  totalCount: number;
}

export async function fetchItemsPage(
  supabase: SupabaseClient<Database>,
  params: { page: number; perPage: number },
): Promise<ItemsPage> {
  const { data, error, count } = await supabase
    .from("items")
    .select("*", { count: "exact" })
    .order("sku")
    .range((params.page - 1) * params.perPage, params.page * params.perPage - 1);

  if (error) throw error;

  return {
    rows: data as unknown as Item[],
    totalCount: count ?? 0,
  };
}

export interface ItemInput {
  sku: string;
  name: string;
  description?: string | null;
  unit: string;
  category?: string | null;
  reorder_point: number;
  reorder_qty: number;
  unit_cost?: number | null;
  image_url?: string | null;
  is_active: boolean;
}

export async function createItem(supabase: SupabaseClient<Database>, input: ItemInput): Promise<Item> {
  const { data, error } = await supabase.from("items").insert(input as never).select("*").single();
  if (error) throw error;
  return data as unknown as Item;
}

export async function updateItem(
  supabase: SupabaseClient<Database>,
  id: string,
  patch: Partial<ItemInput>,
): Promise<Item> {
  const { data, error } = await supabase
    .from("items")
    .update(patch as never)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as Item;
}

/** Lets a foreign-key violation propagate (items with transaction history
 * have no `on delete cascade` from transaction_lines -- see
 * supabase/migrations/20260815090019_transaction_lines_table.sql) so the
 * caller can show a specific "mark it inactive instead" message rather than
 * a raw Postgres error. */
export async function deleteItem(supabase: SupabaseClient<Database>, id: string): Promise<void> {
  const { error } = await supabase.from("items").delete().eq("id", id);
  if (error) throw error;
}

/** Paginated warehouse list for the Warehouses page -- separate from
 * fetchInventoryOverview/fetchFilterOptions, which intentionally fetch the
 * *entire* warehouse list for the Dashboard table and Transactions filter
 * dropdowns. */
export interface WarehousesPage {
  rows: Warehouse[];
  totalCount: number;
}

export async function fetchWarehousesPage(
  supabase: SupabaseClient<Database>,
  params: { page: number; perPage: number },
): Promise<WarehousesPage> {
  const { data, error, count } = await supabase
    .from("warehouses")
    .select("*", { count: "exact" })
    .order("name")
    .range((params.page - 1) * params.perPage, params.page * params.perPage - 1);

  if (error) throw error;

  return {
    rows: data as unknown as Warehouse[],
    totalCount: count ?? 0,
  };
}

export interface WarehouseInput {
  code: string;
  name: string;
  address?: string | null;
  image_url?: string | null;
  is_active: boolean;
}

export async function createWarehouse(
  supabase: SupabaseClient<Database>,
  input: WarehouseInput,
): Promise<Warehouse> {
  const { data, error } = await supabase.from("warehouses").insert(input as never).select("*").single();
  if (error) throw error;
  return data as unknown as Warehouse;
}

export async function updateWarehouse(
  supabase: SupabaseClient<Database>,
  id: string,
  patch: Partial<WarehouseInput>,
): Promise<Warehouse> {
  const { data, error } = await supabase
    .from("warehouses")
    .update(patch as never)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as Warehouse;
}

/** Paginated branch list for the Branches page -- separate from the
 * embedded `branch:branches (id, name)` join used by fetchTransactionLines. */
export interface BranchesPage {
  rows: Branch[];
  totalCount: number;
}

export async function fetchBranchesPage(
  supabase: SupabaseClient<Database>,
  params: { page: number; perPage: number },
): Promise<BranchesPage> {
  const { data, error, count } = await supabase
    .from("branches")
    .select("*", { count: "exact" })
    .order("name")
    .range((params.page - 1) * params.perPage, params.page * params.perPage - 1);

  if (error) throw error;

  return {
    rows: data as unknown as Branch[],
    totalCount: count ?? 0,
  };
}

export interface BranchInput {
  code: string;
  name: string;
  address?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
  image_url?: string | null;
  is_active: boolean;
}

export async function createBranch(
  supabase: SupabaseClient<Database>,
  input: BranchInput,
): Promise<Branch> {
  const { data, error } = await supabase.from("branches").insert(input as never).select("*").single();
  if (error) throw error;
  return data as unknown as Branch;
}

export async function updateBranch(
  supabase: SupabaseClient<Database>,
  id: string,
  patch: Partial<BranchInput>,
): Promise<Branch> {
  const { data, error } = await supabase
    .from("branches")
    .update(patch as never)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as Branch;
}
