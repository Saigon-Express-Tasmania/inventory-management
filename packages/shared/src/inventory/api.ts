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

/**
 * Support for the XLSX stock-input importer (apps/web DashboardPage's
 * "Import" flow). Kept in this file rather than a separate module so it
 * stays next to createStockTransaction, the single-line write path it
 * parallels.
 */

/** Postgres unique_violation -- retried by createImportItem on a generated
 * SKU collision, distinguished from any other insert failure (e.g. RLS
 * denial for a non-admin user), which should propagate immediately. */
function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code?: unknown }).code === "23505";
}

/**
 * Creates a new item for a product name encountered during import that had
 * no existing catalog match. There's no SKU in the spreadsheet, so one is
 * generated from the name and disambiguated on collision; unit defaults to
 * a placeholder since the target headers (SUPPLIERS/DATE/TIME/PRODUCT
 * NAME/QTY/PRICE/TOTAL) don't include a unit column -- an admin can correct
 * it later from the Products page.
 */
export async function createImportItem(supabase: SupabaseClient<Database>, name: string): Promise<Item> {
  const trimmedName = name.trim();
  const slug =
    trimmedName
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "ITEM";
  const baseSku = `IMP-${slug}`;

  let sku = baseSku;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      return await createItem(supabase, {
        sku,
        name: trimmedName,
        unit: "unit",
        reorder_point: 0,
        reorder_qty: 0,
        is_active: true,
      });
    } catch (err) {
      if (attempt === 6 || !isUniqueViolation(err)) throw err;
      sku = `${baseSku}-${attempt + 1}`;
    }
  }
  // Unreachable (the loop above always returns or throws), but keeps
  // TypeScript's control-flow analysis happy without a non-null assertion.
  throw new Error("Failed to create item: exhausted SKU retry attempts");
}

/**
 * Batch counterpart to createImportItem: creates every missing product in as
 * few round trips as possible instead of one insert per product. SKUs are
 * generated and de-duplicated against each other locally first, so the
 * common case (no clash with a SKU already in the database) succeeds in a
 * single bulk insert. If the whole batch is rejected by a real DB-level
 * unique_violation -- e.g. a concurrent import, or an existing item this
 * call's stale `items` snapshot didn't know about -- each name is retried
 * one at a time through createImportItem's slower, collision-safe
 * retry-with-suffix loop, rather than failing the whole import.
 */
export async function createImportItemsBatch(supabase: SupabaseClient<Database>, names: string[]): Promise<Item[]> {
  if (names.length === 0) return [];

  const usedSkus = new Set<string>();
  const rows = names.map((name) => {
    const trimmedName = name.trim();
    const slug =
      trimmedName
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || "ITEM";
    const baseSku = `IMP-${slug}`;
    let sku = baseSku;
    for (let attempt = 2; usedSkus.has(sku); attempt++) sku = `${baseSku}-${attempt}`;
    usedSkus.add(sku);
    return { sku, name: trimmedName, unit: "unit", reorder_point: 0, reorder_qty: 0, is_active: true };
  });

  const { data, error } = await supabase.from("items").insert(rows as never).select("*");
  if (!error) return data as unknown as Item[];
  if (!isUniqueViolation(error)) throw error;

  const items: Item[] = [];
  for (const name of names) items.push(await createImportItem(supabase, name));
  return items;
}

/**
 * Batch-updates items.unit_cost via a single upsert per chunk
 * (`insert ... on conflict (id) do update set ... `) rather than one UPDATE
 * per item. Used by the importer to write the price data pasted in a
 * spreadsheet back onto the catalog, since createImportItem has no price
 * column to seed it from.
 *
 * Takes full `Item` rows (not just `{id, unit_cost}`) even though only
 * unit_cost actually changes: PostgREST's upsert is a plain
 * `INSERT ... ON CONFLICT (id) DO UPDATE`, and Postgres validates a table's
 * NOT NULL constraints (sku/name/unit here) against the row proposed for
 * that speculative INSERT *before* it resolves whether the conflict will
 * route it to DO UPDATE instead -- so a payload with only `id`/`unit_cost`
 * fails with a not-null violation on every call, even though the row always
 * already exists and only an UPDATE was ever intended. Echoing back each
 * item's current values for the other required columns keeps the
 * speculative insert valid without changing anything about the final
 * updated row.
 */
export async function updateItemsUnitCostBatch(
  supabase: SupabaseClient<Database>,
  updates: Item[],
  chunkSize = 200,
): Promise<void> {
  for (let i = 0; i < updates.length; i += chunkSize) {
    const chunk = updates.slice(i, i + chunkSize);
    const { error } = await supabase.from("items").upsert(
      chunk.map((item) => ({
        id: item.id,
        sku: item.sku,
        name: item.name,
        description: item.description,
        unit: item.unit,
        category: item.category,
        reorder_point: item.reorder_point,
        reorder_qty: item.reorder_qty,
        unit_cost: item.unit_cost,
        image_url: item.image_url,
        is_active: item.is_active,
      })) as never,
      { onConflict: "id" },
    );
    if (error) throw error;
  }
}

/**
 * Which of the given row hashes already exist on some transaction_lines
 * row -- used as the pre-import duplicate check. Chunked because
 * PostgREST's `.in()` filter is passed as a query-string value with a
 * practical URL-length ceiling well below what a large spreadsheet's row
 * count could produce.
 */
export async function findExistingImportRowHashes(
  supabase: SupabaseClient<Database>,
  hashes: string[],
): Promise<Set<string>> {
  const found = new Set<string>();
  const chunkSize = 200;
  for (let i = 0; i < hashes.length; i += chunkSize) {
    const chunk = hashes.slice(i, i + chunkSize);
    const { data, error } = await supabase.from("transaction_lines").select("import_row_hash").in(
      "import_row_hash",
      chunk,
    );
    if (error) throw error;
    for (const row of data as unknown as { import_row_hash: string | null }[]) {
      if (row.import_row_hash) found.add(row.import_row_hash);
    }
  }
  return found;
}

export interface ImportTransactionLineInput {
  itemId: string;
  quantity: number;
  unit: string;
  unitPrice: number | null;
  lineTotal: number | null;
  importRowHash: string;
}

export interface ImportTransactionGroupInput {
  warehouseId: string;
  supplierName: string | null;
  /** ISO timestamp. All lines in one group share one (supplier, date, time)
   * key -- see apps/web's import wizard, which groups spreadsheet rows
   * before calling this. */
  occurredAt: string;
  notes?: string;
  lines: ImportTransactionLineInput[];
}

export interface ImportTransactionGroupResult {
  id: string | null;
  error: string | null;
}

/**
 * Multi-line, multi-group counterpart to createStockTransaction, used only
 * by the XLSX importer: each spreadsheet "delivery" (same supplier + date +
 * time) becomes one transactions row with N transaction_lines rows, rather
 * than N separate transactions for what was really one receiving event --
 * and every group in the file is written in two bulk requests per chunk
 * (one INSERT ... RETURNING id for the transactions, one for all their
 * lines once ids come back) instead of two requests per group, since a
 * large import can have thousands of groups. Postgres preserves row order
 * for a single INSERT...RETURNING, so the returned ids line up with `groups`
 * by index for building the lines batch.
 *
 * Chunked (default 200 groups per round trip, matching
 * findExistingImportRowHashes) so a single request doesn't grow unbounded,
 * and so one bad chunk -- e.g. a bad warehouse id -- only fails the groups
 * in that chunk rather than the whole import; `onChunkSaved` reports
 * cumulative row count after each chunk for progress UI.
 */
export async function createImportTransactionsBatch(
  supabase: SupabaseClient<Database>,
  groups: ImportTransactionGroupInput[],
  chunkSize = 200,
  onChunkSaved?: (rowsSavedSoFar: number) => void,
): Promise<ImportTransactionGroupResult[]> {
  const results: ImportTransactionGroupResult[] = [];
  let rowsSaved = 0;

  for (let i = 0; i < groups.length; i += chunkSize) {
    const chunk = groups.slice(i, i + chunkSize);
    try {
      const { data: transactions, error: transactionError } = await supabase
        .from("transactions")
        .insert(
          chunk.map((group) => ({
            type: "input",
            warehouse_id: group.warehouseId,
            supplier_name: group.supplierName,
            occurred_at: group.occurredAt,
            notes: group.notes ?? null,
          })) as never,
        )
        .select("id");

      if (transactionError) throw transactionError;

      const ids = (transactions as unknown as { id: string }[]).map((t) => t.id);

      const lineRows = chunk.flatMap((group, index) =>
        group.lines.map((line) => ({
          transaction_id: ids[index],
          item_id: line.itemId,
          quantity: line.quantity,
          unit: line.unit,
          unit_price: line.unitPrice,
          line_total: line.lineTotal,
          import_row_hash: line.importRowHash,
        })),
      );

      const { error: lineError } = await supabase.from("transaction_lines").insert(lineRows as never);
      if (lineError) throw lineError;

      for (const id of ids) results.push({ id, error: null });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save transaction";
      for (const _group of chunk) results.push({ id: null, error: message });
    }

    rowsSaved += chunk.reduce((sum, group) => sum + group.lines.length, 0);
    onChunkSaved?.(rowsSaved);
  }

  return results;
}
