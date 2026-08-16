-- Catalog-level unit cost per SKU, used by the dashboard's inventory table
-- to compute a Total Cost column (unit_cost * quantity_on_hand summed
-- across warehouses). Nullable: existing/newly-added items have no cost
-- until someone sets one.
alter table public.items
  add column unit_cost numeric(14, 2);
