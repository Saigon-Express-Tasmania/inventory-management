-- New transaction_type value for generic stock write-offs/corrections that
-- are NOT a dispatch to a branch (unlike 'output', which the
-- transactions_output_requires_branch check constraint still requires a
-- branch_id for). Added in its own migration/transaction because Postgres
-- disallows using a newly added enum value in the same transaction that
-- adds it.
alter type public.transaction_type add value 'adjustment';
