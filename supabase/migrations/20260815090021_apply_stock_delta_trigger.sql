-- Core stock-integrity mechanism. Fires after any write to transaction_lines
-- and keeps stock_levels in sync.
--
-- private.upsert_stock_delta() deliberately does NOT use
-- `insert ... on conflict do update`. That form validates the row's CHECK
-- constraints against the *proposed VALUES* during Postgres's speculative
-- insert attempt, before it has resolved whether a conflict exists and
-- DO UPDATE will actually be used -- so for a negative delta (any output
-- line), the speculative insert of a negative quantity_on_hand fails the
-- `quantity_on_hand >= 0` check immediately, even when a pre-existing
-- positive row would make the final DO UPDATE result perfectly valid. (This
-- is a real, documented Postgres gotcha with upsert-style running-total
-- deltas, not specific to this schema.) Instead: try an UPDATE first (whose
-- SET expression, unlike an upsert's VALUES clause, is validated against
-- the final computed value, and which takes a normal row lock so
-- concurrent same-row writers correctly serialize); if no row exists yet,
-- INSERT one (still correctly rejecting a negative starting value -- e.g.
-- dispatching an item that was never received into this warehouse); if a
-- concurrent transaction wins the race to insert that same first row
-- between our UPDATE and INSERT attempts, catch the resulting
-- unique_violation and loop back to UPDATE.
create or replace function private.upsert_stock_delta(
  p_warehouse_id uuid,
  p_item_id uuid,
  p_delta numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  loop
    update public.stock_levels
    set quantity_on_hand = quantity_on_hand + p_delta
    where warehouse_id = p_warehouse_id
      and item_id = p_item_id;

    if found then
      return;
    end if;

    begin
      insert into public.stock_levels (warehouse_id, item_id, quantity_on_hand)
      values (p_warehouse_id, p_item_id, p_delta);
      return;
    exception when unique_violation then
      -- Lost the race to a concurrent first-insert for this pair; loop
      -- back around and UPDATE against the row it just created.
    end;
  end loop;
end;
$$;

revoke all on function private.upsert_stock_delta(uuid, uuid, numeric) from public, anon, authenticated;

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

    perform private.upsert_stock_delta(v_warehouse_id, old.item_id, -1 * old.quantity * v_sign);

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
    perform private.upsert_stock_delta(v_warehouse_id, old.item_id, -1 * old.quantity * v_sign);
  end if;

  perform private.upsert_stock_delta(v_warehouse_id, new.item_id, new.quantity * v_sign);

  return new;
end;
$$;

revoke all on function private.apply_stock_delta() from public, anon, authenticated;

create trigger apply_stock_delta
  after insert or delete or update of quantity, item_id, transaction_id
  on public.transaction_lines
  for each row
  execute function private.apply_stock_delta();
