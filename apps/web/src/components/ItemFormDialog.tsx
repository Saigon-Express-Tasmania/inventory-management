import * as React from "react";
import {
  ALLOWED_ITEM_IMAGE_CONTENT_TYPES,
  type AllowedItemImageContentType,
  createItem,
  type Item,
  updateItem,
  uploadItemImage,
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

interface ItemFormValues {
  sku: string;
  name: string;
  description: string;
  unit: string;
  category: string;
  reorderPoint: string;
  reorderQty: string;
  unitCost: string;
}

const EMPTY_FORM: ItemFormValues = {
  sku: "",
  name: "",
  description: "",
  unit: "",
  category: "",
  reorderPoint: "0",
  reorderQty: "0",
  unitCost: "",
};

interface ItemFormDialogProps {
  mode: "create" | "edit";
  item?: Item;
  trigger: React.ReactNode;
  onSuccess: () => void;
}

export function ItemFormDialog({ mode, item, trigger, onSuccess }: ItemFormDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState<ItemFormValues>(EMPTY_FORM);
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
        item
          ? {
              sku: item.sku,
              name: item.name,
              description: item.description ?? "",
              unit: item.unit,
              category: item.category ?? "",
              reorderPoint: String(item.reorder_point),
              reorderQty: String(item.reorder_qty),
              unitCost: item.unit_cost != null ? String(item.unit_cost) : "",
            }
          : EMPTY_FORM,
      );
      setIsActive(item?.is_active ?? true);
      setImageUrl(item?.image_url ?? null);
      setError(null);
      setUploadError(null);
    }
  }

  async function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_ITEM_IMAGE_CONTENT_TYPES.includes(file.type as AllowedItemImageContentType)) {
      setUploadError("Please choose a JPEG, PNG, or WEBP image.");
      return;
    }

    setUploading(true);
    setUploadError(null);
    try {
      const { publicUrl } = await uploadItemImage(getSupabase(), {
        blob: file,
        contentType: file.type as AllowedItemImageContentType,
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

    const reorderPoint = Number(form.reorderPoint);
    const reorderQty = Number(form.reorderQty);
    const unitCost = form.unitCost.trim() === "" ? null : Number(form.unitCost);

    if (!form.sku.trim() || !form.name.trim() || !form.unit.trim()) {
      setError("SKU, name, and unit are required.");
      return;
    }
    if (!Number.isFinite(reorderPoint) || !Number.isFinite(reorderQty)) {
      setError("Reorder point and quantity must be numbers.");
      return;
    }
    if (unitCost != null && !Number.isFinite(unitCost)) {
      setError("Unit cost must be a number.");
      return;
    }

    const input = {
      sku: form.sku.trim(),
      name: form.name.trim(),
      description: form.description.trim() || null,
      unit: form.unit.trim(),
      category: form.category.trim() || null,
      reorder_point: reorderPoint,
      reorder_qty: reorderQty,
      unit_cost: unitCost,
      image_url: imageUrl,
      is_active: isActive,
    };

    setSubmitting(true);
    setError(null);
    try {
      if (mode === "create") {
        await createItem(getSupabase(), input);
      } else if (item) {
        await updateItem(getSupabase(), item.id, input);
      }
      setOpen(false);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${mode === "create" ? "create" : "update"} product`);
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
            <SheetTitle>{mode === "create" ? "Add product" : "Edit product"}</SheetTitle>
            <SheetDescription>
              {mode === "create" ? "Add a new item to the catalog." : `${item?.sku} — ${item?.name}`}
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
                <Label htmlFor="item-image" className="cursor-pointer">
                  <Button asChild variant="outline" size="sm" disabled={uploading}>
                    <span>{uploading ? "Uploading..." : "Change image"}</span>
                  </Button>
                </Label>
                <input
                  id="item-image"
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
                <Label htmlFor="sku">SKU</Label>
                <Input
                  id="sku"
                  required
                  value={form.sku}
                  onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="unit">Unit</Label>
                <Input
                  id="unit"
                  required
                  placeholder="kg, box, L..."
                  value={form.unit}
                  onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                />
              </div>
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

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="description">Description</Label>
              <textarea
                id="description"
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className={cn(
                  "flex w-full rounded-md border border-border bg-background px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                )}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="category">Category</Label>
              <Input
                id="category"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reorder-point">Reorder point</Label>
                <Input
                  id="reorder-point"
                  type="number"
                  min="0"
                  step="any"
                  value={form.reorderPoint}
                  onChange={(e) => setForm((f) => ({ ...f, reorderPoint: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reorder-qty">Reorder qty</Label>
                <Input
                  id="reorder-qty"
                  type="number"
                  min="0"
                  step="any"
                  value={form.reorderQty}
                  onChange={(e) => setForm((f) => ({ ...f, reorderQty: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="unit-cost">Unit cost</Label>
                <Input
                  id="unit-cost"
                  type="number"
                  min="0"
                  step="any"
                  value={form.unitCost}
                  onChange={(e) => setForm((f) => ({ ...f, unitCost: e.target.value }))}
                />
              </div>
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
