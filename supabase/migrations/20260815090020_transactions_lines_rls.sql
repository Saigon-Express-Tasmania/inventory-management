create policy "transactions_select_by_warehouse_access"
  on public.transactions
  for select
  to authenticated
  using (public.is_admin() or public.has_warehouse_access(warehouse_id));

create policy "transactions_insert_by_warehouse_access"
  on public.transactions
  for insert
  to authenticated
  with check (
    (public.is_admin() or public.has_warehouse_access(warehouse_id))
    and created_by = auth.uid()
  );

-- Only admins can update a transaction (e.g. voiding it). Ordinary
-- corrections to a line's quantity go through override_line_quantity(),
-- not an update on this table.
create policy "transactions_update_admin_only"
  on public.transactions
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.transactions from anon, authenticated;
grant select, insert, update on public.transactions to authenticated;
grant all on public.transactions to service_role;

create policy "transaction_lines_select_via_parent"
  on public.transaction_lines
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.transactions t
      where t.id = transaction_lines.transaction_id
        and (public.is_admin() or public.has_warehouse_access(t.warehouse_id))
    )
  );

create policy "transaction_lines_insert_via_parent"
  on public.transaction_lines
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.transactions t
      where t.id = transaction_lines.transaction_id
        and (public.is_admin() or public.has_warehouse_access(t.warehouse_id))
    )
  );

-- No update policy: a posted quantity can only change via
-- override_line_quantity(), which is also the only path that writes an
-- audit row. No delete policy: lines are corrected, not removed.
revoke all on public.transaction_lines from anon, authenticated;
grant select, insert on public.transaction_lines to authenticated;
grant all on public.transaction_lines to service_role;
