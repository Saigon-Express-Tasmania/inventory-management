create or replace function public.has_warehouse_access(p_warehouse_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
    or exists (
      select 1
      from public.user_warehouse_access uwa
      where uwa.warehouse_id = p_warehouse_id
        and uwa.user_id = auth.uid()
    );
$$;

revoke all on function public.has_warehouse_access(uuid) from public;
grant execute on function public.has_warehouse_access(uuid) to authenticated, service_role;
