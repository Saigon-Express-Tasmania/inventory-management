import * as React from "react";
import {
  ALLOWED_WAREHOUSE_IMAGE_CONTENT_TYPES,
  type AllowedWarehouseImageContentType,
  createWarehouse,
  updateWarehouse,
  uploadWarehouseImage,
  type Warehouse,
} from "@inventory/shared";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

function extFromContentType(contentType: string): string {
  if (contentType === "image/jpeg") return "jpg";
  return contentType.split("/")[1] ?? "bin";
}

interface WarehouseFormValues {
  code: string;
  name: string;
  address: string;
}

const EMPTY_FORM: WarehouseFormValues = {
  code: "",
  name: "",
  address: "",
};

interface WarehouseFormDialogProps {
  mode: "create" | "edit";
  warehouse?: Warehouse;
  trigger: React.ReactNode;
  onSuccess: () => void;
}

export function WarehouseFormDialog({ mode, warehouse, trigger, onSuccess }: WarehouseFormDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState<WarehouseFormValues>(EMPTY_FORM);
  const [isActive, setIsActive] = React.useState(true);
  const [imageUrl, setImageUrl] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setForm(
        warehouse
          ? {
              code: warehouse.code,
              name: warehouse.name,
              address: warehouse.address ?? "",
            }
          : EMPTY_FORM,
      );
      setIsActive(warehouse?.is_active ?? true);
      setImageUrl(warehouse?.image_url ?? null);
      setError(null);
      setUploadError(null);
    }
  }

  async function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_WAREHOUSE_IMAGE_CONTENT_TYPES.includes(file.type as AllowedWarehouseImageContentType)) {
      setUploadError("Please choose a JPEG, PNG, or WEBP image.");
      return;
    }

    setUploading(true);
    setUploadError(null);
    try {
      const { publicUrl } = await uploadWarehouseImage(getSupabase(), {
        blob: file,
        contentType: file.type as AllowedWarehouseImageContentType,
        fileExt: extFromContentType(file.type),
      });
      setImageUrl(publicUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!form.code.trim() || !form.name.trim()) {
      setError("Code and name are required.");
      return;
    }

    const input = {
      code: form.code.trim(),
      name: form.name.trim(),
      address: form.address.trim() || null,
      image_url: imageUrl,
      is_active: isActive,
    };

    setSubmitting(true);
    setError(null);
    try {
      if (mode === "create") {
        await createWarehouse(getSupabase(), input);
      } else if (warehouse) {
        await updateWarehouse(getSupabase(), warehouse.id, input);
      }
      setOpen(false);
      onSuccess();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Failed to ${mode === "create" ? "create" : "update"} warehouse`,
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent>
        <form onSubmit={handleSubmit} className="flex h-full min-h-0 flex-col">
          <SheetHeader>
            <SheetTitle>{mode === "create" ? "Add warehouse" : "Edit warehouse"}</SheetTitle>
            <SheetDescription>
              {mode === "create" ? "Add a new warehouse location." : `${warehouse?.code} — ${warehouse?.name}`}
            </SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-4 pr-1">
            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex items-center gap-4">
              {imageUrl ? (
                <img src={imageUrl} alt="" className="h-20 w-20 rounded-md border border-border object-cover" />
              ) : (
                <div className="h-20 w-20 rounded-md border border-border bg-muted" />
              )}
              <div className="flex flex-col gap-1">
                <Label htmlFor="warehouse-image" className="cursor-pointer">
                  <Button asChild variant="outline" size="sm" disabled={uploading}>
                    <span>{uploading ? "Uploading..." : "Change image"}</span>
                  </Button>
                </Label>
                <input
                  id="warehouse-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploading}
                  onChange={handleImageChange}
                />
                {uploadError && <p className="text-sm text-destructive">{uploadError}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="code">Code</Label>
                <Input
                  id="code"
                  required
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="address">Address</Label>
              <textarea
                id="address"
                rows={2}
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                className={cn(
                  "flex w-full rounded-md border border-border bg-background px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                )}
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                id="is-active"
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              <Label htmlFor="is-active">Active</Label>
            </div>
          </div>
          <SheetFooter>
            <Button type="submit" disabled={submitting || uploading}>
              {submitting ? "Saving..." : "Save"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
