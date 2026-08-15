create table public.branches (
  id uuid primary key default gen_random_uuid(),
  code extensions.citext not null unique,
  name text not null,
  address text,
  contact_phone text,
  contact_email text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger set_updated_at
  before update on public.branches
  for each row
  execute function public.set_updated_at();

alter table public.branches enable row level security;
