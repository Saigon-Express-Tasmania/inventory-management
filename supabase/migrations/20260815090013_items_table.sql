create table public.items (
  id uuid primary key default gen_random_uuid(),
  sku extensions.citext not null unique,
  name text not null,
  description text,
  unit text not null,
  category text,
  reorder_point numeric(14, 3) not null default 0,
  reorder_qty numeric(14, 3) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

comment on column public.items.unit is
  'Free-text unit of measure (e.g. kg, box, each). A dedicated units-of-measure table with conversions is a documented future step, not needed for MVP.';

create index items_name_trgm_idx
  on public.items using gin (name extensions.gin_trgm_ops);

create trigger set_updated_at
  before update on public.items
  for each row
  execute function public.set_updated_at();

alter table public.items enable row level security;
