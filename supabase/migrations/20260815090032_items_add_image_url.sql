-- Product image, shown in the Dashboard's inventory table and set via the
-- Products page's add/edit form (uploaded to Cloudflare R2 through the
-- r2-presign-item-image Edge Function -- see supabase/docs/README.md).
alter table public.items
  add column image_url text;
