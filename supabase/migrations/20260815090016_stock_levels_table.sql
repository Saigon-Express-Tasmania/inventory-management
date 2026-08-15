-- Maintained table (not a view) so the current on-hand quantity can be
-- row-locked during concurrent writes. See private.apply_stock_delta() --
-- this table is only ever written by that trigger function; there is no
-- insert/update/delete grant to authenticated below.
create table public.stock_levels (
  warehouse_id uuid not null references public.warehouses (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete cascade,
  quantity_on_hand numeric(14, 3) not null default 0 check (quantity_on_hand >= 0),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (warehouse_id, item_id)
);

create trigger set_updated_at
  before update on public.stock_levels
  for each row
  execute function public.set_updated_at();

alter table public.stock_levels enable row level security;
