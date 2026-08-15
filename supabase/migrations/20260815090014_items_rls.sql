create policy "items_select_any_authenticated"
  on public.items
  for select
  to authenticated
  using (true);

create policy "items_insert_admin_only"
  on public.items
  for insert
  to authenticated
  with check (public.is_admin());

create policy "items_update_admin_only"
  on public.items
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "items_delete_admin_only"
  on public.items
  for delete
  to authenticated
  using (public.is_admin());

revoke all on public.items from anon, authenticated;
grant select, insert, update, delete on public.items to authenticated;
grant all on public.items to service_role;
