create table public.parsed_email_drafts (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.warehouses (id),
  branch_id uuid references public.branches (id),
  type public.transaction_type not null,
  raw_text text not null,
  parse_method public.parse_method not null,
  confidence numeric(5, 4),
  status public.draft_status not null default 'pending_review',
  committed_transaction_id uuid references public.transactions (id),
  created_by uuid not null references public.profiles (id) default auth.uid(),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint parsed_email_drafts_output_requires_branch
    check (type = 'input' or (type = 'output' and branch_id is not null))
);

-- Now that parsed_email_drafts exists, wire up transactions.draft_id
-- (deferred from 20260815090018 for correct migration ordering).
alter table public.transactions
  add constraint transactions_draft_id_fkey
  foreign key (draft_id) references public.parsed_email_drafts (id);

create trigger set_updated_at
  before update on public.parsed_email_drafts
  for each row
  execute function public.set_updated_at();

alter table public.parsed_email_drafts enable row level security;

create table public.parsed_email_draft_lines (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.parsed_email_drafts (id) on delete cascade,
  line_index int not null,
  raw_line_text text not null,
  matched_item_id uuid references public.items (id),
  match_confidence numeric(5, 4),
  parsed_quantity numeric(14, 3),
  parsed_unit text,
  needs_manual_mapping boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index parsed_email_draft_lines_draft_id_idx
  on public.parsed_email_draft_lines (draft_id);

create trigger set_updated_at
  before update on public.parsed_email_draft_lines
  for each row
  execute function public.set_updated_at();

alter table public.parsed_email_draft_lines enable row level security;
