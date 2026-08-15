-- Security-definer trampoline that turns a reviewed draft into a real,
-- stock-affecting transaction. Inserting transaction_lines here re-triggers
-- apply_stock_delta, so a committed draft goes through exactly the same
-- stock-safe path as a manually-entered transaction -- no duplicated logic.
create or replace function private.commit_parsed_draft(p_draft_id uuid)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_draft public.parsed_email_drafts%rowtype;
  v_transaction public.transactions%rowtype;
  v_unresolved_lines text;
begin
  select * into v_draft
  from public.parsed_email_drafts
  where id = p_draft_id
  for update;

  if not found then
    raise exception 'parsed_email_draft % not found', p_draft_id;
  end if;

  if v_draft.status <> 'pending_review' then
    raise exception 'draft % is not pending review (status = %)', p_draft_id, v_draft.status;
  end if;

  select string_agg(line_index::text, ', ' order by line_index)
  into v_unresolved_lines
  from public.parsed_email_draft_lines
  where draft_id = p_draft_id
    and matched_item_id is null;

  if v_unresolved_lines is not null then
    raise exception 'draft % has unresolved item matches on line(s): %', p_draft_id, v_unresolved_lines;
  end if;

  insert into public.transactions (
    type, source, warehouse_id, branch_id, occurred_at, draft_id, created_by
  ) values (
    v_draft.type, 'email_parsed', v_draft.warehouse_id, v_draft.branch_id, timezone('utc', now()), v_draft.id, auth.uid()
  )
  returning * into v_transaction;

  insert into public.transaction_lines (transaction_id, item_id, quantity, unit)
  select
    v_transaction.id,
    dl.matched_item_id,
    dl.parsed_quantity,
    coalesce(dl.parsed_unit, i.unit)
  from public.parsed_email_draft_lines dl
  join public.items i on i.id = dl.matched_item_id
  where dl.draft_id = p_draft_id;

  update public.parsed_email_drafts
  set status = 'committed',
      committed_transaction_id = v_transaction.id,
      reviewed_by = auth.uid(),
      reviewed_at = timezone('utc', now())
  where id = p_draft_id;

  return v_transaction;
end;
$$;

revoke all on function private.commit_parsed_draft(uuid) from public, anon, authenticated;

create or replace function public.commit_parsed_draft(p_draft_id uuid)
returns public.transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_warehouse_id uuid;
begin
  select warehouse_id into v_warehouse_id
  from public.parsed_email_drafts
  where id = p_draft_id;

  if v_warehouse_id is null then
    raise exception 'parsed_email_draft % not found', p_draft_id;
  end if;

  if not (public.is_admin() or public.has_warehouse_access(v_warehouse_id)) then
    raise exception 'not authorized to commit this draft';
  end if;

  return private.commit_parsed_draft(p_draft_id);
end;
$$;

revoke all on function public.commit_parsed_draft(uuid) from public;
grant execute on function public.commit_parsed_draft(uuid) to authenticated, service_role;
