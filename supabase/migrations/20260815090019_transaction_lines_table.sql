create table public.transaction_lines (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  item_id uuid not null references public.items (id),
  quantity numeric(14, 3) not null check (quantity > 0),
  unit text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

comment on column public.transaction_lines.unit is
  'Snapshot of items.unit at insert time, immune to later catalog edits.';

create index transaction_lines_transaction_id_idx on public.transaction_lines (transaction_id);
create index transaction_lines_item_id_idx on public.transaction_lines (item_id);

create trigger set_updated_at
  before update on public.transaction_lines
  for each row
  execute function public.set_updated_at();

alter table public.transaction_lines enable row level security;
