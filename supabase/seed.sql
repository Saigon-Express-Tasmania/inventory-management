-- Local dev seed data, run automatically by `supabase db reset`
-- (see [db.seed] in config.toml). Not used against a hosted project.

-- Demo users. private.handle_new_user() (20260815090005) fires on insert
-- into auth.users and creates the matching public.profiles row for each.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values
  (
    '00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
    'authenticated', 'authenticated', 'admin@example.com',
    extensions.crypt('Password123!', extensions.gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}', '{}', '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
    'authenticated', 'authenticated', 'staff@example.com',
    extensions.crypt('Password123!', extensions.gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}', '{}', '', '', '', ''
  )
on conflict (id) do nothing;

update public.profiles set role = 'admin', full_name = 'Demo Admin'
  where id = '11111111-1111-1111-1111-111111111111';
update public.profiles set full_name = 'Demo Staff'
  where id = '22222222-2222-2222-2222-222222222222';

-- Warehouses
insert into public.warehouses (id, code, name, address) values
  ('a1111111-0000-0000-0000-000000000001', 'WH-01', 'Central Warehouse', '100 Industrial Way'),
  ('a1111111-0000-0000-0000-000000000002', 'WH-02', 'North Depot', '250 North Ave')
on conflict (id) do nothing;

-- Branches
insert into public.branches (id, code, name, address, contact_phone, contact_email) values
  ('b2222222-0000-0000-0000-000000000001', 'BR-DOWNTOWN', 'Downtown Bistro', '10 Main St', '555-0101', 'downtown@example.com'),
  ('b2222222-0000-0000-0000-000000000002', 'BR-UPTOWN', 'Uptown Grill', '20 High St', '555-0102', 'uptown@example.com'),
  ('b2222222-0000-0000-0000-000000000003', 'BR-WESTSIDE', 'Westside Kitchen', '30 West Blvd', '555-0103', 'westside@example.com')
on conflict (id) do nothing;

-- Demo Staff can only see/operate on WH-01. Demo Admin sees everything via
-- is_admin() and doesn't need a row here.
insert into public.user_warehouse_access (user_id, warehouse_id, granted_by) values
  ('22222222-2222-2222-2222-222222222222', 'a1111111-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111')
on conflict do nothing;

-- Items
insert into public.items (id, sku, name, unit, category, reorder_point, reorder_qty) values
  ('c3333333-0000-0000-0000-000000000001', 'SKU-0001', 'Chicken Breast', 'kg', 'Meat', 10, 20),
  ('c3333333-0000-0000-0000-000000000002', 'SKU-0002', 'Ground Beef', 'kg', 'Meat', 10, 20),
  ('c3333333-0000-0000-0000-000000000003', 'SKU-0003', 'Salmon Fillet', 'kg', 'Seafood', 5, 10),
  ('c3333333-0000-0000-0000-000000000004', 'SKU-0004', 'Romaine Lettuce', 'box', 'Produce', 5, 10),
  ('c3333333-0000-0000-0000-000000000005', 'SKU-0005', 'Roma Tomatoes', 'box', 'Produce', 5, 10),
  ('c3333333-0000-0000-0000-000000000006', 'SKU-0006', 'Yellow Onions', 'box', 'Produce', 5, 10),
  ('c3333333-0000-0000-0000-000000000007', 'SKU-0007', 'Russet Potatoes', 'box', 'Produce', 8, 15),
  ('c3333333-0000-0000-0000-000000000008', 'SKU-0008', 'Mozzarella Cheese', 'kg', 'Dairy', 6, 12),
  ('c3333333-0000-0000-0000-000000000009', 'SKU-0009', 'Whole Milk', 'L', 'Dairy', 20, 40),
  ('c3333333-0000-0000-0000-000000000010', 'SKU-0010', 'Unsalted Butter', 'kg', 'Dairy', 5, 10),
  ('c3333333-0000-0000-0000-000000000011', 'SKU-0011', 'All-Purpose Flour', 'kg', 'Dry Goods', 15, 25),
  ('c3333333-0000-0000-0000-000000000012', 'SKU-0012', 'Olive Oil', 'L', 'Dry Goods', 8, 15),
  ('c3333333-0000-0000-0000-000000000013', 'SKU-0013', 'Kosher Salt', 'kg', 'Dry Goods', 5, 10),
  ('c3333333-0000-0000-0000-000000000014', 'SKU-0014', 'Black Pepper', 'kg', 'Dry Goods', 2, 5),
  ('c3333333-0000-0000-0000-000000000015', 'SKU-0015', 'Paper Napkins', 'case', 'Supplies', 10, 20)
on conflict (id) do nothing;

-- Sample transactions so stock_levels, the transactions list, and the
-- audit/detail views all have something to render immediately.
insert into public.transactions (id, type, warehouse_id, supplier_name, occurred_at, created_by) values
  ('d4444444-0000-0000-0000-000000000001', 'input', 'a1111111-0000-0000-0000-000000000001', 'Fresh Farms Produce Co.', now() - interval '2 days', '11111111-1111-1111-1111-111111111111')
on conflict (id) do nothing;

insert into public.transaction_lines (transaction_id, item_id, quantity, unit) values
  ('d4444444-0000-0000-0000-000000000001', 'c3333333-0000-0000-0000-000000000001', 50, 'kg'),
  ('d4444444-0000-0000-0000-000000000001', 'c3333333-0000-0000-0000-000000000004', 20, 'box'),
  ('d4444444-0000-0000-0000-000000000001', 'c3333333-0000-0000-0000-000000000009', 100, 'L')
on conflict do nothing;

insert into public.transactions (id, type, warehouse_id, branch_id, occurred_at, created_by) values
  ('d4444444-0000-0000-0000-000000000002', 'output', 'a1111111-0000-0000-0000-000000000001', 'b2222222-0000-0000-0000-000000000001', now() - interval '1 day', '22222222-2222-2222-2222-222222222222')
on conflict (id) do nothing;

insert into public.transaction_lines (transaction_id, item_id, quantity, unit) values
  ('d4444444-0000-0000-0000-000000000002', 'c3333333-0000-0000-0000-000000000001', 15, 'kg'),
  ('d4444444-0000-0000-0000-000000000002', 'c3333333-0000-0000-0000-000000000004', 5, 'box')
on conflict do nothing;
