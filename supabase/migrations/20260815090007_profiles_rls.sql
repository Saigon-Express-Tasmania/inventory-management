-- Prevents a non-admin from granting themselves (or anyone) the admin role
-- through an otherwise-permitted "update own profile" call.
create or replace function private.enforce_profile_role_immutable()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role <> old.role and not (public.is_admin() or auth.role() = 'service_role') then
    raise exception 'only admins can change a profile role';
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_profile_role_immutable() from public, anon, authenticated;

create trigger enforce_profile_role_immutable
  before update on public.profiles
  for each row
  execute function private.enforce_profile_role_immutable();

create policy "profiles_select_own_or_admin"
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid() or public.is_admin());

create policy "profiles_update_own_or_admin"
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

revoke all on public.profiles from anon, authenticated;
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
