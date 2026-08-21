-- Deletes every row that supabase/seed.sql inserts, EXCEPT the two demo
-- users (auth.users / public.profiles stay untouched -- any real accounts
-- created since seeding are obviously untouched too, since this only
-- targets seed.sql's hard-coded ids).
--
-- Usage:
--   supabase db execute -f supabase/scripts/clear-seed-data.sql   # linked/local project
--   psql "$DATABASE_URL" -f supabase/scripts/clear-seed-data.sql  # direct connection
--
-- Safe to re-run: every delete is scoped to seed.sql's explicit ids, so a
-- second run just deletes zero rows. Wrapped in one transaction, so a
-- foreign-key error (e.g. real parsed_email_drafts/quantity_override rows
-- still pointing at seeded warehouses/branches/items -- data this script
-- deliberately does NOT cascade-delete, since it isn't part of seed.sql)
-- rolls back everything rather than leaving a half-cleared DB.

begin;

-- quantity_override_audit_log has no ON DELETE CASCADE from
-- transaction_lines/transactions, so any override history recorded against
-- the seeded transactions must go first or the transaction_lines delete
-- below will fail.
delete from public.quantity_override_audit_log
where transaction_id in (
  'd4444444-0000-0000-0000-000000000001',
  'd4444444-0000-0000-0000-000000000002'
);

-- transaction_lines cascades from transactions, but deleting lines
-- explicitly (rather than relying on the cascade) guarantees
-- private.apply_stock_delta() sees the parent transaction row still present
-- when it reverses each line's stock delta.
delete from public.transaction_lines
where id in (
  'e5555555-0000-0000-0000-000000000001',
  'e5555555-0000-0000-0000-000000000002',
  'e5555555-0000-0000-0000-000000000003',
  'e5555555-0000-0000-0000-000000000004',
  'e5555555-0000-0000-0000-000000000005'
);

delete from public.transactions
where id in (
  'd4444444-0000-0000-0000-000000000001',
  'd4444444-0000-0000-0000-000000000002'
);

-- items.id has no cascading FK from transaction_lines, so this must run
-- after the transaction_lines delete above. Cascades to any leftover
-- stock_levels rows for these items (should already be zeroed out by the
-- transaction_lines delete's stock-delta reversal).
delete from public.items
where id in (
  'c3333333-0000-0000-0000-000000000001',
  'c3333333-0000-0000-0000-000000000002',
  'c3333333-0000-0000-0000-000000000003',
  'c3333333-0000-0000-0000-000000000004',
  'c3333333-0000-0000-0000-000000000005',
  'c3333333-0000-0000-0000-000000000006',
  'c3333333-0000-0000-0000-000000000007',
  'c3333333-0000-0000-0000-000000000008',
  'c3333333-0000-0000-0000-000000000009',
  'c3333333-0000-0000-0000-000000000010',
  'c3333333-0000-0000-0000-000000000011',
  'c3333333-0000-0000-0000-000000000012',
  'c3333333-0000-0000-0000-000000000013',
  'c3333333-0000-0000-0000-000000000014',
  'c3333333-0000-0000-0000-000000000015'
);

delete from public.branches
where id in (
  'b2222222-0000-0000-0000-000000000001',
  'b2222222-0000-0000-0000-000000000002',
  'b2222222-0000-0000-0000-000000000003'
);

-- warehouses cascades to user_warehouse_access (removing the demo staff
-- grant on WH-01) and to any leftover stock_levels rows -- the demo users
-- themselves are untouched, since profiles/auth.users don't reference
-- warehouses.
delete from public.warehouses
where id in (
  'a1111111-0000-0000-0000-000000000001',
  'a1111111-0000-0000-0000-000000000002'
);

commit;
