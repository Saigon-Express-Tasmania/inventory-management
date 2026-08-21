import * as React from "react";
import type { Warehouse } from "@inventory/shared";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface WarehouseSelectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses: Warehouse[];
  submitting?: boolean;
  onBack: () => void;
  onConfirm: (warehouseId: string) => void;
}

export function WarehouseSelectDialog({
  open,
  onOpenChange,
  warehouses,
  submitting = false,
  onBack,
  onConfirm,
}: WarehouseSelectDialogProps) {
  const [warehouseId, setWarehouseId] = React.useState("");

  React.useEffect(() => {
    if (open) setWarehouseId("");
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Target warehouse</SheetTitle>
          <SheetDescription>Which warehouse is receiving this stock?</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="import-warehouse">Warehouse</Label>
          <Select value={warehouseId} onValueChange={setWarehouseId} disabled={submitting}>
            <SelectTrigger id="import-warehouse">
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
        <SheetFooter>
          <Button variant="outline" onClick={onBack} disabled={submitting}>
            Back
          </Button>
          <Button disabled={!warehouseId || submitting} onClick={() => onConfirm(warehouseId)}>
            {submitting ? "Checking..." : "Continue"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
