-- Core stock-integrity mechanism. Fires after any write to transaction_lines
-- and keeps stock_levels in sync via an upsert. `insert ... on conflict do
-- update` takes an implicit row lock on the (warehouse_id, item_id) row for
-- the rest of the enclosing transaction, so two concurrent writers touching
-- the same item/warehouse serialize correctly instead of racing. The
-- quantity_on_hand >= 0 check constraint on stock_levels is what actually
-- rejects a would-be-negative result -- since it fires inside the same
-- upsert statement, the whole enclosing transaction (including the
-- transaction_lines write) rolls back atomically.
create or replace function private.apply_stock_delta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type public.transaction_type;
  v_warehouse_id uuid;
  v_sign numeric;
begin
  if tg_op = 'DELETE' then
    select t.type, t.warehouse_id into v_type, v_warehouse_id
    from public.transactions t
    where t.id = old.transaction_id;

    v_sign := case when v_type = 'input' then 1 else -1 end;

    insert into public.stock_levels (warehouse_id, item_id, quantity_on_hand)
    values (v_warehouse_id, old.item_id, -1 * old.quantity * v_sign)
    on conflict (warehouse_id, item_id)
    do update set quantity_on_hand = stock_levels.quantity_on_hand - (old.quantity * v_sign);

    return old;
  end if;

  select t.type, t.warehouse_id into v_type, v_warehouse_id
  from public.transactions t
  where t.id = new.transaction_id;

  v_sign := case when v_type = 'input' then 1 else -1 end;

  if tg_op = 'UPDATE' then
    -- Reverse the old line's effect first (against old.item_id, in case the
    -- item itself was changed) so an UPDATE nets out correctly regardless
    -- of what changed.
    insert into public.stock_levels (warehouse_id, item_id, quantity_on_hand)
    values (v_warehouse_id, old.item_id, -1 * old.quantity * v_sign)
    on conflict (warehouse_id, item_id)
    do update set quantity_on_hand = stock_levels.quantity_on_hand - (old.quantity * v_sign);
  end if;

  insert into public.stock_levels (warehouse_id, item_id, quantity_on_hand)
  values (v_warehouse_id, new.item_id, new.quantity * v_sign)
  on conflict (warehouse_id, item_id)
  do update set quantity_on_hand = stock_levels.quantity_on_hand + (new.quantity * v_sign);

  return new;
end;
$$;

revoke all on function private.apply_stock_delta() from public, anon, authenticated;

create trigger apply_stock_delta
  after insert or delete or update of quantity, item_id, transaction_id
  on public.transaction_lines
  for each row
  execute function private.apply_stock_delta();
