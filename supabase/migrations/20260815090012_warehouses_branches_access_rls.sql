-- warehouses: staff see only warehouses they have access to; admins see all;
-- only admins mutate.
create policy "warehouses_select_by_access"
  on public.warehouses
  for select
  to authenticated
  using (public.is_admin() or public.has_warehouse_access(id));

create policy "warehouses_insert_admin_only"
  on public.warehouses
  for insert
  to authenticated
  with check (public.is_admin());

create policy "warehouses_update_admin_only"
  on public.warehouses
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "warehouses_delete_admin_only"
  on public.warehouses
  for delete
  to authenticated
  using (public.is_admin());

revoke all on public.warehouses from anon, authenticated;
grant select, insert, update, delete on public.warehouses to authenticated;
grant all on public.warehouses to service_role;

-- branches: shared reference data across the whole restaurant group -- every
-- authenticated staff member can read; only admins mutate.
create policy "branches_select_any_authenticated"
  on public.branches
  for select
  to authenticated
  using (true);

create policy "branches_insert_admin_only"
  on public.branches
  for insert
  to authenticated
  with check (public.is_admin());

create policy "branches_update_admin_only"
  on public.branches
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "branches_delete_admin_only"
  on public.branches
  for delete
  to authenticated
  using (public.is_admin());

revoke all on public.branches from anon, authenticated;
grant select, insert, update, delete on public.branches to authenticated;
grant all on public.branches to service_role;

-- user_warehouse_access: users can see their own grants; admins see/manage
-- all. No update policy -- revoke+regrant (delete then insert) instead of
-- mutating a membership row.
create policy "uwa_select_own_or_admin"
  on public.user_warehouse_access
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "uwa_insert_admin_only"
  on public.user_warehouse_access
  for insert
  to authenticated
  with check (public.is_admin());

create policy "uwa_delete_admin_only"
  on public.user_warehouse_access
  for delete
  to authenticated
  using (public.is_admin());

revoke all on public.user_warehouse_access from anon, authenticated;
grant select, insert, delete on public.user_warehouse_access to authenticated;
grant all on public.user_warehouse_access to service_role;
