-- Drop every data-validity CHECK constraint in the schema. Deleting a
-- transaction_lines row can legitimately drive stock_levels negative (e.g.
-- deleting an old 'input' line after later transactions already consumed
-- that stock) and the non-negative check on stock_levels was rejecting
-- that reversal outright -- see the failing DELETE reported against
-- stock_levels_quantity_on_hand_check. Since this project no longer wants
-- these checks blocking otherwise-legitimate add/delete operations at all,
-- remove all of them rather than special-casing this one.
--
-- RLS policies (the "with check (...)" clauses on create policy) are
-- authorization, not data validity, and are untouched here.

alter table public.stock_levels
  drop constraint stock_levels_quantity_on_hand_check;

alter table public.transaction_lines
  drop constraint transaction_lines_quantity_check;

alter table public.transactions
  drop constraint transactions_output_requires_branch;

alter table public.parsed_email_drafts
  drop constraint parsed_email_drafts_output_requires_branch;
