-- Many-to-many: which staff users can see/operate on which warehouses. This
-- is the actual RLS scoping mechanism for non-admin users (see
-- has_warehouse_access() in the next migration) -- admins bypass it entirely.
create table public.user_warehouse_access (
  user_id uuid not null references public.profiles (id) on delete cascade,
  warehouse_id uuid not null references public.warehouses (id) on delete cascade,
  granted_by uuid references public.profiles (id),
  granted_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, warehouse_id)
);

comment on table public.user_warehouse_access is
  'Membership rows are immutable; revoking access means deleting the row (no updated_at/status column).';

alter table public.user_warehouse_access enable row level security;
