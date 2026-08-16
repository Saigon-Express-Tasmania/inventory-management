import * as React from "react";
import { createStockTransaction, type Item, type Warehouse } from "@inventory/shared";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

interface StockActionDialogProps {
  mode: "add" | "deduct";
  item: Item;
  warehouses: Warehouse[];
  onSuccess: () => void;
}

export function StockActionDialog({ mode, item, warehouses, onSuccess }: StockActionDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [warehouseId, setWarehouseId] = React.useState("");
  const [quantity, setQuantity] = React.useState("");
  const [supplierName, setSupplierName] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState(false);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setWarehouseId("");
      setQuantity("");
      setSupplierName("");
      setNotes("");
      setError(null);
      setSuccess(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const parsedQuantity = Number(quantity);
    if (!warehouseId) {
      setError("Choose a warehouse.");
      return;
    }
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      setError("Enter a quantity greater than 0.");
      return;
    }
    if (!notes.trim()) {
      setError("Enter a reason for this stock change.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await createStockTransaction(getSupabase(), {
        type: mode === "add" ? "input" : "adjustment",
        warehouseId,
        itemId: item.id,
        quantity: parsedQuantity,
        unit: item.unit,
        supplierName: mode === "add" ? supplierName.trim() || undefined : undefined,
        notes: notes.trim(),
      });
      setSuccess(true);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${mode === "add" ? "add" : "deduct"} stock`);
    } finally {
      setSubmitting(false);
    }
  }

  const title = mode === "add" ? "Add stock" : "Deduct stock";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant={mode === "add" ? "default" : "outline"} size="sm">
          {mode === "add" ? "+ Add" : "− Deduct"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        {success ? (
          <>
            <DialogHeader>
              <DialogTitle>{title} recorded</DialogTitle>
              <DialogDescription>
                {item.name} ({item.sku}) has been updated.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button onClick={() => handleOpenChange(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>
                {item.name} ({item.sku})
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              {error && <p className="text-sm text-destructive">{error}</p>}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="warehouse">Warehouse</Label>
                <Select value={warehouseId} onValueChange={setWarehouseId}>
                  <SelectTrigger id="warehouse">
                    <SelectValue placeholder="Choose a warehouse" />
                  </SelectTrigger>
                  <SelectContent>
                    {warehouses.map((warehouse) => (
                      <SelectItem key={warehouse.id} value={warehouse.id}>
                        {warehouse.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="quantity">Quantity ({item.unit})</Label>
                <Input
                  id="quantity"
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
              {mode === "add" && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="supplier">Supplier (optional)</Label>
                  <Input id="supplier" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} />
                </div>
              )}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reason">Reason</Label>
                <textarea
                  id="reason"
                  required
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    mode === "add"
                      ? "e.g. supplier delivery, return from branch"
                      : "e.g. damaged, expired, stock count correction"
                  }
                  className={cn(
                    "flex w-full rounded-md border border-border bg-background px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                  )}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Saving..." : title}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
