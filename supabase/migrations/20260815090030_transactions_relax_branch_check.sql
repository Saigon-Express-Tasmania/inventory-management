-- Relax transactions_output_requires_branch (20260815090018) so the new
-- 'adjustment' type (generic stock write-off/correction, e.g. from the
-- dashboard's "Deduct stock" action) doesn't require a branch_id like
-- 'output' (dispatch-to-branch) still does.
alter table public.transactions
  drop constraint transactions_output_requires_branch;

alter table public.transactions
  add constraint transactions_output_requires_branch
  check (type in ('input', 'adjustment') or (type = 'output' and branch_id is not null));
