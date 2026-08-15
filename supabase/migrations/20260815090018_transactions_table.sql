-- Single table for both receiving (input) and dispatch (output) flows --
-- header fields are ~90% shared, so this keeps RLS, the audit path, the
-- stock trigger, and the UI to one implementation each. Type-specific rules
-- (output requires a branch) are enforced by the check constraint below.
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  type public.transaction_type not null,
  status public.transaction_status not null default 'posted',
  source public.transaction_source not null default 'manual',
  warehouse_id uuid not null references public.warehouses (id),
  branch_id uuid references public.branches (id),
  supplier_name text,
  occurred_at timestamptz not null default timezone('utc', now()),
  notes text,
  draft_id uuid,
  created_by uuid not null references public.profiles (id) default auth.uid(),
  voided_by uuid references public.profiles (id),
  voided_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint transactions_output_requires_branch
    check (type = 'input' or (type = 'output' and branch_id is not null))
);

comment on column public.transactions.draft_id is
  'Traceability back to the parsed_email_drafts row that produced this transaction when source = ''email_parsed''. FK added in a later migration once parsed_email_drafts exists.';

create index transactions_warehouse_id_idx on public.transactions (warehouse_id);
create index transactions_branch_id_idx on public.transactions (branch_id);
create index transactions_occurred_at_idx on public.transactions (occurred_at desc);

create trigger set_updated_at
  before update on public.transactions
  for each row
  execute function public.set_updated_at();

alter table public.transactions enable row level security;
