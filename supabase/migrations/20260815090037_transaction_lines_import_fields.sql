-- Supports the XLSX stock-input import feature (apps/web's Dashboard
-- "Import" button). A receiving spreadsheet carries a per-line unit price
-- and line total that transaction_lines had no columns for (unit_cost only
-- lives on items, as a catalog default, not a per-receipt snapshot) --
-- add both here, nullable, since every other write path (StockActionDialog)
-- has no price data to supply.
--
-- import_row_hash lets the importer detect "this exact row was already
-- imported" if the same file is uploaded twice: the client hashes each
-- row's (supplier, date, time, product name, qty, price, total) before
-- writing, and pre-checks those hashes against this column. Nullable
-- because only import-originated lines have one; the partial unique index
-- (rather than a plain column-level unique constraint) lets every
-- manually-entered line keep a null hash without colliding with each other.
alter table public.transaction_lines
  add column unit_price numeric(14, 2),
  add column line_total numeric(14, 2),
  add column import_row_hash text;

create unique index transaction_lines_import_row_hash_idx
  on public.transaction_lines (import_row_hash)
  where import_row_hash is not null;
