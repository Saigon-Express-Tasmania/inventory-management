import type { RowValidationError } from "@/lib/import/types";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Progress } from "@/components/ui/progress";

export interface ImportProgressState {
  phase: "matching" | "saving" | "done";
  current: number;
  total: number;
  itemsCreated: number;
  transactionsCreated: number;
  rowsImported: number;
  rowsSkippedDuplicate: number;
  rowErrors: RowValidationError[];
}

const PHASE_LABEL: Record<ImportProgressState["phase"], string> = {
  matching: "Matching products",
  saving: "Saving transactions",
  done: "Done",
};

interface ImportProgressDialogProps {
  open: boolean;
  state: ImportProgressState;
  onClose: () => void;
}

export function ImportProgressDialog({ open, state, onClose }: ImportProgressDialogProps) {
  const running = state.phase !== "done";
  const percent = state.total === 0 ? 0 : Math.round((state.current / state.total) * 100);

  return (
    <Sheet open={open} onOpenChange={(next) => !next && !running && onClose()}>
      <SheetContent
        className={running ? "[&>button]:hidden" : undefined}
        onPointerDownOutside={(e) => running && e.preventDefault()}
        onEscapeKeyDown={(e) => running && e.preventDefault()}
      >
        {running ? (
          <>
            <SheetHeader>
              <SheetTitle>Importing stock</SheetTitle>
              <SheetDescription>Please keep this open until the import finishes.</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-3">
              <Progress value={percent} />
              <p className="text-sm text-muted-foreground">
                {PHASE_LABEL[state.phase]} — row {Math.min(state.current, state.total)} of {state.total}
              </p>
            </div>
          </>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle>Import complete</SheetTitle>
              <SheetDescription>Here's what happened.</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-2 text-sm">
              <p>
                <span className="font-medium">{state.rowsImported}</span> row{state.rowsImported === 1 ? "" : "s"}{" "}
                imported across <span className="font-medium">{state.transactionsCreated}</span> transaction
                {state.transactionsCreated === 1 ? "" : "s"}.
              </p>
              {state.itemsCreated > 0 && (
                <p>
                  <span className="font-medium">{state.itemsCreated}</span> new product
                  {state.itemsCreated === 1 ? "" : "s"} created.
                </p>
              )}
              {state.rowsSkippedDuplicate > 0 && (
                <p>
                  <span className="font-medium">{state.rowsSkippedDuplicate}</span> duplicate row
                  {state.rowsSkippedDuplicate === 1 ? "" : "s"} skipped.
                </p>
              )}
              {state.rowErrors.length > 0 && (
                <div className="flex flex-col gap-1">
                  <p className="font-medium text-destructive">
                    {state.rowErrors.length} row{state.rowErrors.length === 1 ? "" : "s"} failed:
                  </p>
                  <ul className="max-h-40 list-disc overflow-y-auto pl-5 text-xs text-destructive">
                    {state.rowErrors.map((err, i) => (
                      <li key={i}>
                        Row {err.rowNumber}: {err.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <SheetFooter>
              <Button onClick={onClose}>Done</Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
