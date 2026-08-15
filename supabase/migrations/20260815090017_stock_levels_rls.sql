create policy "stock_levels_select_by_warehouse_access"
  on public.stock_levels
  for select
  to authenticated
  using (public.is_admin() or public.has_warehouse_access(warehouse_id));

-- No insert/update/delete policies for authenticated: every write to this
-- table happens inside private.apply_stock_delta(), which runs as
-- security definer and is invoked only from transaction_lines triggers.
revoke all on public.stock_levels from anon, authenticated;
grant select on public.stock_levels to authenticated;
grant all on public.stock_levels to service_role;
