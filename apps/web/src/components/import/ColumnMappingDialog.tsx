import * as React from "react";
import { guessColumnMapping } from "@/lib/import/columnMapping";
import type { ColumnTarget, ImportField, ParsedSheet } from "@/lib/import/types";
import { IMPORT_FIELDS, IMPORT_FIELD_LABELS } from "@/lib/import/types";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const FIELD_COLORS: Record<ImportField, string> = {
  SUPPLIER: "border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-900 dark:bg-purple-950/40 dark:text-purple-300",
  DATE: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300",
  TIME: "border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-300",
  PRODUCT_NAME: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300",
  QTY: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300",
  PRICE:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300",
  TOTAL:
    "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-300",
};
const IGNORE_COLOR = "border-border bg-muted text-muted-foreground";

const REQUIRED_FIELDS: ImportField[] = ["PRODUCT_NAME", "QTY"];

interface ColumnMappingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sheets: ParsedSheet[];
  onConfirm: (sheet: ParsedSheet, mapping: ColumnTarget[]) => void;
}

export function ColumnMappingDialog({ open, onOpenChange, sheets, onConfirm }: ColumnMappingDialogProps) {
  const [sheetIndex, setSheetIndex] = React.useState(0);
  const [mapping, setMapping] = React.useState<ColumnTarget[]>([]);

  const sheet: ParsedSheet | undefined = sheets[sheetIndex];

  React.useEffect(() => {
    if (!open) return;
    setSheetIndex(0);
  }, [open]);

  React.useEffect(() => {
    if (!open || !sheet) return;
    setMapping(guessColumnMapping(sheet.headers, sheet.rows));
  }, [open, sheet]);

  function setColumnTarget(colIndex: number, target: ColumnTarget) {
    setMapping((prev) => prev.map((current, i) => (i === colIndex ? target : current)));
  }

  const usedFields = new Set(mapping.filter((target): target is ImportField => target !== "IGNORE"));
  const missingRequired = REQUIRED_FIELDS.filter((field) => !usedFields.has(field));
  const canContinue = sheet !== undefined && missingRequired.length === 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>Map spreadsheet columns</SheetTitle>
          <SheetDescription>
            Confirm which column holds each field. Unmapped columns are ignored during import.
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-4 pr-1">
          {sheets.length > 1 && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Sheet</span>
              <Select value={String(sheetIndex)} onValueChange={(value) => setSheetIndex(Number(value))}>
                <SelectTrigger className="w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sheets.map((s, index) => (
                    <SelectItem key={s.sheetName} value={String(index)}>
                      {s.sheetName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {!sheet ? (
            <p className="text-sm text-destructive">No sheets with recognizable data were found in this file.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <div className="flex min-w-max gap-3 p-3">
                {sheet.headers.map((header, colIndex) => {
                  const target = mapping[colIndex] ?? "IGNORE";
                  const color = target === "IGNORE" ? IGNORE_COLOR : FIELD_COLORS[target];
                  const samples = sheet.rows
                    .slice(0, 3)
                    .map((row) => row[colIndex])
                    .filter((v) => v !== null && v !== undefined && v !== "");

                  return (
                    <div key={colIndex} className="flex w-44 flex-shrink-0 flex-col gap-2">
                      <div className={cn("rounded-md border px-2.5 py-1.5 text-xs font-semibold", color)}>
                        {header || `Column ${colIndex + 1}`}
                      </div>
                      <Select
                        value={target}
                        onValueChange={(value) => setColumnTarget(colIndex, value as ColumnTarget)}
                      >
                        <SelectTrigger className="text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="IGNORE">Ignore</SelectItem>
                          {IMPORT_FIELDS.map((field) => (
                            <SelectItem
                              key={field}
                              value={field}
                              disabled={usedFields.has(field) && target !== field}
                            >
                              {IMPORT_FIELD_LABELS[field]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                        {samples.length === 0 ? (
                          <span className="italic">no sample data</span>
                        ) : (
                          samples.map((value, i) => (
                            <span key={i} className="truncate">
                              {value instanceof Date ? value.toLocaleString() : String(value)}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {missingRequired.length > 0 && sheet && (
            <p className="text-sm text-destructive">
              Map a column to {missingRequired.map((f) => IMPORT_FIELD_LABELS[f]).join(" and ")} to continue.
            </p>
          )}
        </div>

        <SheetFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!canContinue} onClick={() => sheet && onConfirm(sheet, mapping)}>
            Continue
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
