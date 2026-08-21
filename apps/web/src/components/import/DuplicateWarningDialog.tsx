import type { ResolvedImportRow } from "@/lib/import/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";

interface DuplicateWarningDialogProps {
  open: boolean;
  duplicates: ResolvedImportRow[];
  newRowCount: number;
  onCancel: () => void;
  onProceed: () => void;
}

export function DuplicateWarningDialog({ open, duplicates, newRowCount, onCancel, onProceed }: DuplicateWarningDialogProps) {
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onCancel()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Badge variant="warning">{duplicates.length}</Badge>
            Possible duplicate rows found
          </SheetTitle>
          <SheetDescription>
            These rows match a transaction already imported before, or repeat another row in this same file (same
            supplier, product, date/time, qty, price, and total). They'll be skipped if you continue.
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-md border border-border">
          <ul className="divide-y divide-border text-sm">
            {duplicates.map((row) => (
              <li key={row.rowNumber} className="flex flex-col gap-0.5 px-3 py-2">
                <span className="font-medium">
                  Row {row.rowNumber} — {row.productName ?? "(no product name)"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {row.supplier ? `${row.supplier} · ` : ""}
                  {new Date(row.occurredAt).toLocaleString()} · qty {row.qty ?? "—"}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-sm text-muted-foreground">
          {newRowCount > 0
            ? `${newRowCount} other row${newRowCount === 1 ? "" : "s"} in this file are new and will still be imported.`
            : "Every row in this file has already been imported."}
        </p>

        <SheetFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel import
          </Button>
          <Button onClick={onProceed} disabled={newRowCount === 0}>
            Import {newRowCount} non-duplicate row{newRowCount === 1 ? "" : "s"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
