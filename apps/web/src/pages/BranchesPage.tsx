import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { fetchBranchesPage, type Branch } from "@inventory/shared";
import { useAuth } from "@/context/AuthContext";
import { getSupabase } from "@/lib/supabase/client";
import { BranchFormDialog } from "@/components/BranchFormDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const PER_PAGE_OPTIONS = [10, 25, 50, 100];
const DEFAULT_PER_PAGE = 25;

export default function BranchesPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";

  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const perPage = PER_PAGE_OPTIONS.includes(Number(searchParams.get("perPage")))
    ? Number(searchParams.get("perPage"))
    : DEFAULT_PER_PAGE;

  const [rows, setRows] = React.useState<Branch[]>([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchBranchesPage(getSupabase(), { page, perPage });
      setRows(result.rows);
      setTotalCount(result.totalCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load branches");
    } finally {
      setLoading(false);
    }
  }, [page, perPage]);

  React.useEffect(() => {
    load();
  }, [load]);

  function updateParams(patch: Record<string, string | null>, resetPage = true) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    if (resetPage) next.delete("page");
    setSearchParams(next, { replace: true });
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / perPage));
  const rangeStart = totalCount === 0 ? 0 : (page - 1) * perPage + 1;
  const rangeEnd = Math.min(page * perPage, totalCount);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Branches</h1>
          <p className="text-sm text-muted-foreground">Manage branch locations.</p>
        </div>
        {isAdmin && (
          <BranchFormDialog mode="create" onSuccess={load} trigger={<Button size="sm">+ Add branch</Button>} />
        )}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading branches...</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No branches found.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Image</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Address</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Active</TableHead>
              {isAdmin && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((branch) => (
              <TableRow key={branch.id}>
                <TableCell>
                  {branch.image_url ? (
                    <img
                      src={branch.image_url}
                      alt=""
                      className="h-10 w-10 rounded-md border border-border object-cover"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-md border border-border bg-muted" />
                  )}
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{branch.code}</TableCell>
                <TableCell className="font-medium">{branch.name}</TableCell>
                <TableCell>{branch.address ?? "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {branch.contact_phone || branch.contact_email ? (
                    <div className="flex flex-col">
                      {branch.contact_phone && <span>{branch.contact_phone}</span>}
                      {branch.contact_email && <span>{branch.contact_email}</span>}
                    </div>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={branch.is_active ? "success" : "outline"}>
                    {branch.is_active ? "Active" : "Inactive"}
                  </Badge>
                </TableCell>
                {isAdmin && (
                  <TableCell className="text-right">
                    <BranchFormDialog
                      mode="edit"
                      branch={branch}
                      onSuccess={load}
                      trigger={
                        <Button variant="outline" size="sm">
                          Edit
                        </Button>
                      }
                    />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          {totalCount === 0 ? "No results" : `Showing ${rangeStart}–${rangeEnd} of ${totalCount}`}
        </p>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-sm text-muted-foreground">Per page</span>
            <Select value={String(perPage)} onValueChange={(value) => updateParams({ perPage: value })}>
              <SelectTrigger className="w-20">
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
            onClick={() => updateParams({ page: String(page - 1) }, false)}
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
            onClick={() => updateParams({ page: String(page + 1) }, false)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
