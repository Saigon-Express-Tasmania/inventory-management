import * as React from "react";
import { Loader2 } from "lucide-react";
import {
  createImportItemsBatch,
  createImportTransactionsBatch,
  findExistingImportRowHashes,
  updateItemsUnitCostBatch,
  type Item,
  type ImportTransactionLineInput,
  type Warehouse,
} from "@inventory/shared";
import { getSupabase } from "@/lib/supabase/client";
import { parseWorkbook } from "@/lib/import/parseWorkbook";
import { mapAndHashRows, partitionDuplicateRows } from "@/lib/import/resolveRows";
import type { ColumnTarget, ParsedSheet, ResolvedImportRow, RowValidationError } from "@/lib/import/types";
import { ColumnMappingDialog } from "@/components/import/ColumnMappingDialog";
import { WarehouseSelectDialog } from "@/components/import/WarehouseSelectDialog";
import { DuplicateWarningDialog } from "@/components/import/DuplicateWarningDialog";
import { ImportProgressDialog, type ImportProgressState } from "@/components/import/ImportProgressDialog";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type Step = "parsing" | "mapping" | "warehouse" | "duplicates" | "progress";

/** Lets the "Reading file..." dialog paint before the (synchronous, CPU-heavy) parse blocks the main thread. */
function nextPaint(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

interface Group {
  supplier: string | null;
  occurredAt: string;
  lines: ImportTransactionLineInput[];
  rowNumbers: number[];
}

const EMPTY_PROGRESS: ImportProgressState = {
  phase: "matching",
  current: 0,
  total: 0,
  itemsCreated: 0,
  transactionsCreated: 0,
  rowsImported: 0,
  rowsSkippedDuplicate: 0,
  rowErrors: [],
};

interface ImportWizardProps {
  file: File | null;
  items: Item[];
  warehouses: Warehouse[];
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function ImportWizard({ file, items, warehouses, onOpenChange, onSuccess }: ImportWizardProps) {
  const [sheets, setSheets] = React.useState<ParsedSheet[]>([]);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [step, setStep] = React.useState<Step>("parsing");
  const [selectedSheet, setSelectedSheet] = React.useState<ParsedSheet | null>(null);
  const [mapping, setMapping] = React.useState<ColumnTarget[]>([]);
  const [pendingWarehouseId, setPendingWarehouseId] = React.useState<string | null>(null);
  const [checkingDuplicates, setCheckingDuplicates] = React.useState(false);
  const [keepRows, setKeepRows] = React.useState<ResolvedImportRow[]>([]);
  const [duplicateRows, setDuplicateRows] = React.useState<ResolvedImportRow[]>([]);
  const [initialErrors, setInitialErrors] = React.useState<RowValidationError[]>([]);
  const [progressState, setProgressState] = React.useState<ImportProgressState>(EMPTY_PROGRESS);

  React.useEffect(() => {
    if (!file) return;
    let cancelled = false;
    setParseError(null);
    setSheets([]);
    setStep("parsing");

    file
      .arrayBuffer()
      // Yields to the browser so the "Reading file..." panel actually paints
      // before the synchronous, CPU-heavy parseWorkbook() call blocks the
      // main thread -- otherwise a big file just freezes the UI with no
      // feedback until parsing finishes.
      .then(async (buffer) => {
        if (cancelled) return buffer;
        await nextPaint();
        return buffer;
      })
      .then((buffer) => {
        if (cancelled) return;
        const parsed = parseWorkbook(buffer);
        if (parsed.length === 0) {
          setParseError("No recognizable data found in this file. Check that it has a header row and at least one data row.");
        }
        setSheets(parsed);
        setStep("mapping");
      })
      .catch((err: unknown) => {
        if (!cancelled) setParseError(err instanceof Error ? err.message : "Failed to read this file.");
      });

    return () => {
      cancelled = true;
    };
  }, [file]);

  function handleClose() {
    setSheets([]);
    setParseError(null);
    setStep("parsing");
    setSelectedSheet(null);
    setMapping([]);
    setPendingWarehouseId(null);
    setKeepRows([]);
    setDuplicateRows([]);
    setInitialErrors([]);
    setProgressState(EMPTY_PROGRESS);
    onOpenChange(false);
  }

  function handleMappingConfirm(sheet: ParsedSheet, colMapping: ColumnTarget[]) {
    setSelectedSheet(sheet);
    setMapping(colMapping);
    setStep("warehouse");
  }

  async function handleWarehouseConfirm(warehouseId: string) {
    if (!selectedSheet) return;
    setCheckingDuplicates(true);
    try {
      const { rows, errors } = await mapAndHashRows(selectedSheet, mapping);
      setInitialErrors(errors);

      const existing =
        rows.length > 0 ? await findExistingImportRowHashes(getSupabase(), rows.map((r) => r.hash)) : new Set<string>();
      // Checks both against hashes already in the database *and* against
      // each other -- two rows can legitimately hash the same within one
      // file (e.g. the same product received twice on one invoice at an
      // identical qty/price/total), and without this second check they'd
      // both look "new" against the DB and then collide with each other on
      // transaction_lines_import_row_hash_idx when inserted together.
      const { keep, duplicates } = partitionDuplicateRows(rows, existing);
      setKeepRows(keep);
      setDuplicateRows(duplicates);

      if (duplicates.length > 0) {
        setStep("duplicates");
      } else {
        setStep("progress");
        await runImport(keep, warehouseId, errors, selectedSheet);
      }
    } catch (err) {
      setStep("progress");
      setProgressState({
        ...EMPTY_PROGRESS,
        phase: "done",
        rowErrors: [{ rowNumber: 0, message: err instanceof Error ? err.message : "Failed to prepare import" }],
      });
    } finally {
      setCheckingDuplicates(false);
    }
  }

  async function handleDuplicatesProceed() {
    if (!selectedSheet || !pendingWarehouseId) return;
    setStep("progress");
    await runImport(keepRows, pendingWarehouseId, initialErrors, selectedSheet, duplicateRows.length, duplicateRows);
  }

  async function runImport(
    rows: ResolvedImportRow[],
    warehouseId: string,
    baseErrors: RowValidationError[],
    sheet: ParsedSheet,
    skippedDuplicateCount = 0,
    /** Rows skipped as duplicates -- their transaction line already exists,
     * so they must NOT be inserted again, but they still carry legitimate
     * price data for their product (e.g. re-uploading a previously-imported
     * file, or an old import that predates unit_cost syncing) and should
     * still count toward the catalog cost update below. */
    duplicateRowsForCost: ResolvedImportRow[] = [],
  ) {
    const supabase = getSupabase();
    const total = rows.length;
    const rowErrors: RowValidationError[] = [...baseErrors];
    setProgressState({
      phase: "matching",
      current: 0,
      total,
      itemsCreated: 0,
      transactionsCreated: 0,
      rowsImported: 0,
      rowsSkippedDuplicate: skippedDuplicateCount,
      rowErrors,
    });

    const itemCache = new Map<string, Item>();
    for (const item of items) itemCache.set(item.name.trim().toLowerCase(), item);

    // One batch insert for every product this file references that isn't in
    // the catalog yet, instead of one insert per new product.
    const missingNames = new Map<string, string>();
    for (const row of rows) {
      const key = (row.productName ?? "").trim().toLowerCase();
      if (key && !itemCache.has(key) && !missingNames.has(key)) missingNames.set(key, row.productName ?? "");
    }

    let itemsCreated = 0;
    if (missingNames.size > 0) {
      try {
        const created = await createImportItemsBatch(supabase, [...missingNames.values()]);
        for (const item of created) itemCache.set(item.name.trim().toLowerCase(), item);
        itemsCreated = created.length;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to create products";
        for (const row of rows) {
          const key = (row.productName ?? "").trim().toLowerCase();
          if (missingNames.has(key)) rowErrors.push({ rowNumber: row.rowNumber, message });
        }
      }
    }

    setProgressState((prev) => ({ ...prev, phase: "matching", current: total }));

    const groups = new Map<string, Group>();
    // Quantity-weighted average price per item across this file's rows,
    // written back onto items.unit_cost below so the Dashboard's Unit
    // Cost/Total Cost columns (unit_cost * quantity on hand, migration
    // `090031`) populate for stock brought in via import -- createImportItem
    // has no price column to seed it from at creation time. Fed from both
    // the rows actually being inserted and, further below, duplicate rows
    // that are skipped from insertion but still describe real prices.
    const costByItem = new Map<string, { item: Item; qty: number; cost: number }>();
    function addToCostAgg(item: Item, row: ResolvedImportRow) {
      const price = row.price ?? (row.qty && row.total != null ? row.total / row.qty : null);
      if (price == null || price <= 0 || !row.qty) return;
      const agg = costByItem.get(item.id) ?? { item, qty: 0, cost: 0 };
      agg.qty += row.qty;
      agg.cost += row.qty * price;
      costByItem.set(item.id, agg);
    }

    for (const row of rows) {
      const key = (row.productName ?? "").trim().toLowerCase();
      const item = itemCache.get(key);
      if (!item) continue; // product creation failed above; already recorded as a row error

      addToCostAgg(item, row);

      const groupKey = `${row.supplier ?? ""}|${row.occurredAt}`;
      let group = groups.get(groupKey);
      if (!group) {
        group = { supplier: row.supplier, occurredAt: row.occurredAt, lines: [], rowNumbers: [] };
        groups.set(groupKey, group);
      }
      group.lines.push({
        itemId: item.id,
        quantity: row.qty ?? 0,
        unit: item.unit,
        unitPrice: row.price,
        lineTotal: row.total,
        importRowHash: row.hash,
      });
      group.rowNumbers.push(row.rowNumber);
    }

    // Duplicate rows never reach transaction insertion, but their price is
    // still current information about the product -- most commonly hit when
    // re-uploading a file whose rows now all hash as duplicates, which
    // should still let the catalog's unit_cost catch up.
    for (const row of duplicateRowsForCost) {
      const key = (row.productName ?? "").trim().toLowerCase();
      const item = itemCache.get(key);
      if (item) addToCostAgg(item, row);
    }

    setProgressState((prev) => ({ ...prev, phase: "saving", current: 0 }));

    const groupList = [...groups.values()];
    const noteBase = `Imported from "${file?.name ?? "spreadsheet"}" (sheet "${sheet.sheetName}")`;

    const results = await createImportTransactionsBatch(
      supabase,
      groupList.map((group) => ({
        warehouseId,
        supplierName: group.supplier,
        occurredAt: group.occurredAt,
        notes: noteBase,
        lines: group.lines,
      })),
      200,
      (rowsSavedSoFar) => setProgressState((prev) => ({ ...prev, current: rowsSavedSoFar })),
    );

    let transactionsCreated = 0;
    let rowsImported = 0;
    results.forEach((result, index) => {
      const group = groupList[index];
      if (!group) return;
      if (result.error) {
        for (const rowNumber of group.rowNumbers) rowErrors.push({ rowNumber, message: result.error! });
      } else {
        transactionsCreated++;
        rowsImported += group.lines.length;
      }
    });

    if (costByItem.size > 0) {
      try {
        await updateItemsUnitCostBatch(
          supabase,
          [...costByItem.values()].map(({ item, qty, cost }) => ({
            ...item,
            unit_cost: Math.round((cost / qty) * 100) / 100,
          })),
        );
      } catch (err) {
        // The stock import itself already succeeded above, so this doesn't
        // roll anything back -- but it must still surface, otherwise a
        // silent failure here looks identical to "nothing to update" and
        // items.unit_cost quietly stays stale.
        rowErrors.push({
          rowNumber: 0,
          message: `Imported, but failed to update catalog unit cost: ${err instanceof Error ? err.message : "unknown error"}`,
        });
      }
    }

    setProgressState((prev) => ({
      ...prev,
      phase: "done",
      itemsCreated,
      transactionsCreated,
      rowsImported,
      rowErrors,
    }));
    onSuccess();
  }

  if (!file) return null;

  if (parseError) {
    return (
      <Sheet open onOpenChange={(next) => !next && handleClose()}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Couldn't read this file</SheetTitle>
            <SheetDescription>{parseError}</SheetDescription>
          </SheetHeader>
          <SheetFooter>
            <Button onClick={handleClose}>Close</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <>
      <Sheet open={step === "parsing"} onOpenChange={(next) => !next && handleClose()}>
        <SheetContent onPointerDownOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
          <SheetHeader>
            <SheetTitle>Reading file...</SheetTitle>
            <SheetDescription>Parsing "{file.name}". This can take a moment for large spreadsheets.</SheetDescription>
          </SheetHeader>
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        </SheetContent>
      </Sheet>
      <ColumnMappingDialog
        open={step === "mapping" && sheets.length > 0}
        onOpenChange={(next) => !next && handleClose()}
        sheets={sheets}
        onConfirm={handleMappingConfirm}
      />
      <WarehouseSelectDialog
        open={step === "warehouse"}
        onOpenChange={(next) => !next && handleClose()}
        warehouses={warehouses}
        submitting={checkingDuplicates}
        onBack={() => setStep("mapping")}
        onConfirm={(warehouseId) => {
          setPendingWarehouseId(warehouseId);
          void handleWarehouseConfirm(warehouseId);
        }}
      />
      <DuplicateWarningDialog
        open={step === "duplicates"}
        duplicates={duplicateRows}
        newRowCount={keepRows.length}
        onCancel={handleClose}
        onProceed={() => void handleDuplicatesProceed()}
      />
      <ImportProgressDialog open={step === "progress"} state={progressState} onClose={handleClose} />
    </>
  );
}
