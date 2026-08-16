import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  fetchFilterOptions,
  fetchTransactionLines,
  type FilterOptions,
  type TransactionLineRow,
} from "@inventory/shared";
import { getSupabase } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const PER_PAGE_OPTIONS = [10, 25, 50, 100];
const DEFAULT_PER_PAGE = 25;

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

type TransactionType = TransactionLineRow["transaction"]["type"];

function typeBadgeVariant(type: TransactionType): "success" | "outline" | "warning" {
  if (type === "input") return "success";
  if (type === "output") return "outline";
  return "warning";
}

function typeLabel(type: TransactionType): string {
  if (type === "input") return "Input";
  if (type === "output") return "Output";
  return "Adjustment";
}

function TransactionLineTableRow({ row }: { row: TransactionLineRow }) {
  const notes = row.transaction.notes?.trim();
  const tableRow = (
    <TableRow className={notes ? "cursor-help" : undefined}>
      <TableCell className="text-sm text-muted-foreground">
        {DATE_TIME_FORMAT.format(new Date(row.transaction.occurred_at))}
      </TableCell>
      <TableCell>
        <Badge variant={typeBadgeVariant(row.transaction.type)}>{typeLabel(row.transaction.type)}</Badge>
      </TableCell>
      <TableCell>
        <span className="font-medium">{row.item.name}</span>{" "}
        <span className="text-xs text-muted-foreground">({row.item.sku})</span>
      </TableCell>
      <TableCell>{row.transaction.warehouse.name}</TableCell>
      <TableCell>
        {row.quantity} {row.unit}
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">
        {row.transaction.type === "input" &&
          (row.transaction.supplier_name ? `Supplier: ${row.transaction.supplier_name}` : "—")}
        {row.transaction.type === "output" &&
          (row.transaction.branch ? `Branch: ${row.transaction.branch.name}` : "—")}
        {row.transaction.type === "adjustment" &&
          (row.transaction.notes ? `Reason: ${row.transaction.notes}` : "—")}
      </TableCell>
      <TableCell>
        <Badge variant={row.transaction.status === "void" ? "destructive" : "outline"}>
          {row.transaction.status}
        </Badge>
      </TableCell>
    </TableRow>
  );

  if (!notes) return tableRow;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{tableRow}</TooltipTrigger>
      <TooltipContent>
        <p className="whitespace-pre-wrap">{notes}</p>
      </TooltipContent>
    </Tooltip>
  );
}

export default function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const warehouseId = searchParams.get("warehouse") ?? "all";
  const itemId = searchParams.get("item") ?? "all";
  const dateFrom = searchParams.get("from") ?? "";
  const dateTo = searchParams.get("to") ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const perPage = PER_PAGE_OPTIONS.includes(Number(searchParams.get("perPage")))
    ? Number(searchParams.get("perPage"))
    : DEFAULT_PER_PAGE;

  const [filterOptions, setFilterOptions] = React.useState<FilterOptions>({ items: [], warehouses: [] });
  const [rows, setRows] = React.useState<TransactionLineRow[]>([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    fetchFilterOptions(getSupabase())
      .then(setFilterOptions)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load filter options"));
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchTransactionLines(getSupabase(), {
      warehouseId: warehouseId === "all" ? undefined : warehouseId,
      itemId: itemId === "all" ? undefined : itemId,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      page,
      perPage,
    })
      .then((result) => {
        if (cancelled) return;
        setRows(result.rows);
        setTotalCount(result.totalCount);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load transactions");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [warehouseId, itemId, dateFrom, dateTo, page, perPage]);

  function updateFilters(patch: Record<string, string | null>, resetPage = true) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === "" || value === "all") {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    if (resetPage) next.delete("page");
    setSearchParams(next, { replace: true });
  }

  const hasActiveFilters = warehouseId !== "all" || itemId !== "all" || Boolean(dateFrom) || Boolean(dateTo);
  const totalPages = Math.max(1, Math.ceil(totalCount / perPage));
  const rangeStart = totalCount === 0 ? 0 : (page - 1) * perPage + 1;
  const rangeEnd = Math.min(page * perPage, totalCount);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Transactions</h1>
          <p className="text-sm text-muted-foreground">
            Every input, output, and adjustment stock movement across your warehouses.
          </p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link to="/">← Back to dashboard</Link>
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="filter-warehouse">Warehouse</Label>
          <Select value={warehouseId} onValueChange={(value) => updateFilters({ warehouse: value })}>
            <SelectTrigger id="filter-warehouse" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All warehouses</SelectItem>
              {filterOptions.warehouses.map((warehouse) => (
                <SelectItem key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="filter-item">Item</Label>
          <Select value={itemId} onValueChange={(value) => updateFilters({ item: value })}>
            <SelectTrigger id="filter-item" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All items</SelectItem>
              {filterOptions.items.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.sku} — {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="filter-from">From</Label>
          <Input
            id="filter-from"
            type="date"
            className="w-40"
            value={dateFrom}
            onChange={(e) => updateFilters({ from: e.target.value || null })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="filter-to">To</Label>
          <Input
            id="filter-to"
            type="date"
            className="w-40"
            value={dateTo}
            onChange={(e) => updateFilters({ to: e.target.value || null })}
          />
        </div>

        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSearchParams(new URLSearchParams({ perPage: String(perPage) }), { replace: true })}
          >
            Clear filters
          </Button>
        )}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading transactions...</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No transactions found.</p>
      ) : (
        <TooltipProvider delayDuration={300}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Item</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead>Quantity</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TransactionLineTableRow key={row.id} row={row} />
              ))}
            </TableBody>
          </Table>
        </TooltipProvider>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          {totalCount === 0 ? "No results" : `Showing ${rangeStart}–${rangeEnd} of ${totalCount}`}
        </p>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Label htmlFor="per-page" className="text-sm text-muted-foreground">
              Per page
            </Label>
            <Select value={String(perPage)} onValueChange={(value) => updateFilters({ perPage: value })}>
              <SelectTrigger id="per-page" className="w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PER_PAGE_OPTIONS.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => updateFilters({ page: String(page - 1) }, false)}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => updateFilters({ page: String(page + 1) }, false)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
