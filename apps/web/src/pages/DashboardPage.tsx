import * as React from "react";
import { Link } from "react-router-dom";
import { fetchInventoryOverview, type Item, type Warehouse } from "@inventory/shared";
import { getSupabase } from "@/lib/supabase/client";
import { ImportWizard } from "@/components/import/ImportWizard";
import { StockActionDialog } from "@/components/StockActionDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const CURRENCY = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

// Cycled by warehouse column index so an arbitrary number of warehouses
// (this is a multi-warehouse app, not just the 2 seeded in dev) each get a
// distinct, readable header color.
const WAREHOUSE_HEADER_COLORS = [
  "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
  "bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300",
  "bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300",
  "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
];

function stockBadgeVariant(quantity: number, reorderPoint: number): "destructive" | "warning" | "success" {
  if (quantity <= 0) return "destructive";
  if (quantity <= reorderPoint) return "warning";
  return "success";
}

export default function DashboardPage() {
  const [items, setItems] = React.useState<Item[]>([]);
  const [warehouses, setWarehouses] = React.useState<Warehouse[]>([]);
  // Map<itemId, Map<warehouseId, quantity_on_hand>>
  const [stockByItem, setStockByItem] = React.useState<Map<string, Map<string, number>>>(new Map());
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadInventory = React.useCallback(async () => {
    setError(null);
    try {
      const overview = await fetchInventoryOverview(getSupabase());
      const stockMap = new Map<string, Map<string, number>>();
      for (const level of overview.stockLevels) {
        if (!stockMap.has(level.item_id)) stockMap.set(level.item_id, new Map());
        stockMap.get(level.item_id)!.set(level.warehouse_id, level.quantity_on_hand);
      }
      setItems(overview.items);
      setWarehouses(overview.warehouses);
      setStockByItem(stockMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const importInputRef = React.useRef<HTMLInputElement>(null);
  const [importFile, setImportFile] = React.useState<File | null>(null);

  const handleImportFile = React.useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImportFile(file);
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Inventory</h1>
        <p className="text-sm text-muted-foreground">Stock on hand across every warehouse you have access to.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm">
          Filters
        </Button>
        <Button variant="outline" size="sm">
          Export
        </Button>
        <Button variant="outline" size="sm" onClick={() => importInputRef.current?.click()}>
          Import
        </Button>
        <input
          ref={importInputRef}
          type="file"
          accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={handleImportFile}
        />
        <Button variant="outline" size="sm" onClick={loadInventory}>
          Refresh
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading inventory...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No items found.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>SKU</TableHead>
              <TableHead>Item</TableHead>
              {warehouses.map((warehouse, index) => (
                <TableHead
                  key={warehouse.id}
                  className={cn("text-center", WAREHOUSE_HEADER_COLORS[index % WAREHOUSE_HEADER_COLORS.length])}
                >
                  {warehouse.name}
                </TableHead>
              ))}
              <TableHead className="text-right">Unit Cost</TableHead>
              <TableHead className="text-right">Total Cost</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const stockByWarehouse = stockByItem.get(item.id);
              const totalQuantity = warehouses.reduce(
                (sum, warehouse) => sum + (stockByWarehouse?.get(warehouse.id) ?? 0),
                0,
              );
              const totalCost = item.unit_cost != null ? item.unit_cost * totalQuantity : null;

              return (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">{item.sku}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt=""
                          className="h-12 w-12 flex-shrink-0 rounded-md border border-border object-cover"
                        />
                      ) : (
                        <div className="h-12 w-12 flex-shrink-0 rounded-md border border-border bg-muted" />
                      )}
                      <div className="flex flex-col gap-1">
                        <Link to={`/transactions?item=${item.id}`} className="font-medium hover:underline">
                          {item.name}
                        </Link>
                        {item.category && (
                          <Badge variant="outline" className="w-fit">
                            {item.category}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  {warehouses.map((warehouse) => {
                    const quantity = stockByWarehouse?.get(warehouse.id) ?? 0;
                    return (
                      <TableCell key={warehouse.id} className="text-center">
                        <Link
                          to={`/transactions?item=${item.id}&warehouse=${warehouse.id}`}
                          className="inline-block transition-opacity hover:opacity-80"
                        >
                          <Badge variant={stockBadgeVariant(quantity, item.reorder_point)}>
                            {quantity} {item.unit}
                          </Badge>
                        </Link>
                      </TableCell>
                    );
                  })}
                  <TableCell className="text-right">
                    {item.unit_cost != null ? CURRENCY.format(item.unit_cost) : "—"}
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    {totalCost != null ? CURRENCY.format(totalCost) : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <StockActionDialog mode="add" item={item} warehouses={warehouses} onSuccess={loadInventory} />
                      <StockActionDialog
                        mode="deduct"
                        item={item}
                        warehouses={warehouses}
                        onSuccess={loadInventory}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      <ImportWizard
        file={importFile}
        items={items}
        warehouses={warehouses}
        onOpenChange={(open) => !open && setImportFile(null)}
        onSuccess={loadInventory}
      />
    </div>
  );
}
