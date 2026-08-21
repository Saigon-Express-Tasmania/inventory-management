-- Any user with access to a transaction's warehouse (not just admins) can
-- now hard-delete it (and its lines) -- same permission level as inserting
-- one (transactions_insert_by_warehouse_access, 20260815090020). Previously
-- neither table had any DELETE grant or policy at all for authenticated,
-- so a mistaken/test transaction could never be removed -- the only
-- designed correction paths were status = 'void' (schema-only, no UI ever
-- sets it) and override_line_quantity() (quantity correction, not
-- removal). Deleting a transactions row already cascades to
-- transaction_lines (on delete cascade, 20260815090019), and
-- private.apply_stock_delta() already fires AFTER DELETE on
-- transaction_lines and reverses the stock impact per line -- no new stock
-- logic is needed here.

-- quantity_override_audit_log referenced transaction_lines/transactions
-- with the default RESTRICT behavior, so deleting a transaction that ever
-- had a quantity override would otherwise fail with an FK violation.
alter table public.quantity_override_audit_log
  drop constraint quantity_override_audit_log_transaction_line_id_fkey,
  drop constraint quantity_override_audit_log_transaction_id_fkey;

alter table public.quantity_override_audit_log
  add constraint quantity_override_audit_log_transaction_line_id_fkey
    foreign key (transaction_line_id) references public.transaction_lines (id) on delete cascade,
  add constraint quantity_override_audit_log_transaction_id_fkey
    foreign key (transaction_id) references public.transactions (id) on delete cascade;

-- A draft shouldn't be deleted just because the transaction it produced
-- was later removed -- null out the link instead of blocking the delete.
alter table public.parsed_email_drafts
  drop constraint parsed_email_drafts_committed_transaction_id_fkey;

alter table public.parsed_email_drafts
  add constraint parsed_email_drafts_committed_transaction_id_fkey
    foreign key (committed_transaction_id) references public.transactions (id) on delete set null;

create policy "transactions_delete_by_warehouse_access"
  on public.transactions
  for delete
  to authenticated
  using (public.is_admin() or public.has_warehouse_access(warehouse_id));

grant delete on public.transactions to authenticated;

create policy "transaction_lines_delete_by_warehouse_access"
  on public.transaction_lines
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.transactions t
      where t.id = transaction_lines.transaction_id
        and (public.is_admin() or public.has_warehouse_access(t.warehouse_id))
    )
  );

grant delete on public.transaction_lines to authenticated;
