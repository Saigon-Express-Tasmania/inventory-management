-- Security-definer trampoline: private.override_line_quantity() does the
-- privileged write (transaction_lines has no update grant to authenticated
-- at all -- see 20260815090020), public.override_line_quantity() checks
-- access and required inputs, then delegates. This is the only path that
-- can change a posted quantity, and it always produces a matching audit row
-- in the same transaction.
create or replace function private.override_line_quantity(
  p_line_id uuid,
  p_new_quantity numeric,
  p_reason text
)
returns public.quantity_override_audit_log
language plpgsql
security definer
set search_path = public
as $$
declare
  v_line public.transaction_lines%rowtype;
  v_audit public.quantity_override_audit_log%rowtype;
begin
  select * into v_line
  from public.transaction_lines
  where id = p_line_id
  for update;

  if not found then
    raise exception 'transaction_line % not found', p_line_id;
  end if;

  update public.transaction_lines
  set quantity = p_new_quantity
  where id = p_line_id;

  insert into public.quantity_override_audit_log (
    transaction_line_id, transaction_id, previous_quantity, new_quantity, reason, changed_by
  ) values (
    p_line_id, v_line.transaction_id, v_line.quantity, p_new_quantity, p_reason, auth.uid()
  )
  returning * into v_audit;

  return v_audit;
end;
$$;

revoke all on function private.override_line_quantity(uuid, numeric, text) from public, anon, authenticated;

create or replace function public.override_line_quantity(
  p_line_id uuid,
  p_new_quantity numeric,
  p_reason text
)
returns public.quantity_override_audit_log
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_warehouse_id uuid;
begin
  if p_new_quantity <= 0 then
    raise exception 'new quantity must be greater than zero';
  end if;

  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'a reason is required to override a quantity';
  end if;

  select t.warehouse_id into v_warehouse_id
  from public.transaction_lines tl
  join public.transactions t on t.id = tl.transaction_id
  where tl.id = p_line_id;

  if v_warehouse_id is null then
    raise exception 'transaction_line % not found', p_line_id;
  end if;

  if not (public.is_admin() or public.has_warehouse_access(v_warehouse_id)) then
    raise exception 'not authorized to override this line';
  end if;

  return private.override_line_quantity(p_line_id, p_new_quantity, p_reason);
end;
$$;

revoke all on function public.override_line_quantity(uuid, numeric, text) from public;
grant execute on function public.override_line_quantity(uuid, numeric, text) to authenticated, service_role;
