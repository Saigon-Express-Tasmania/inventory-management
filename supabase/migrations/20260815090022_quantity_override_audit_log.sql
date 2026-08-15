-- Append-only. Only private.override_line_quantity() ever inserts into this
-- table, so every quantity correction is guaranteed to have a matching
-- audit row -- there is no code path that updates a posted quantity without
-- also logging it.
create table public.quantity_override_audit_log (
  id uuid primary key default gen_random_uuid(),
  transaction_line_id uuid not null references public.transaction_lines (id),
  transaction_id uuid not null references public.transactions (id),
  previous_quantity numeric(14, 3) not null,
  new_quantity numeric(14, 3) not null,
  reason text not null,
  changed_by uuid not null references public.profiles (id) default auth.uid(),
  changed_at timestamptz not null default timezone('utc', now())
);

create index quantity_override_audit_log_transaction_id_idx
  on public.quantity_override_audit_log (transaction_id);

alter table public.quantity_override_audit_log enable row level security;

create policy "override_audit_select_via_parent"
  on public.quantity_override_audit_log
  for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.transactions t
      where t.id = quantity_override_audit_log.transaction_id
        and public.has_warehouse_access(t.warehouse_id)
    )
  );

-- No insert/update/delete policies for authenticated: rows are written
-- exclusively by private.override_line_quantity().
revoke all on public.quantity_override_audit_log from anon, authenticated;
grant select on public.quantity_override_audit_log to authenticated;
grant all on public.quantity_override_audit_log to service_role;
