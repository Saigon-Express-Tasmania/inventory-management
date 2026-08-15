-- app_role: profiles.role. 'admin' is a global escape hatch (see is_admin());
-- 'staff' access is scoped per-warehouse via user_warehouse_access.
create type public.app_role as enum ('admin', 'staff');

-- transaction_type: a single transactions table covers both receiving
-- (input) and dispatch-to-branch (output) flows.
create type public.transaction_type as enum ('input', 'output');

-- transaction_status: corrections use 'void' instead of deleting rows, so
-- history and audit trails stay intact.
create type public.transaction_status as enum ('posted', 'void');

-- transaction_source: distinguishes manually-entered transactions from ones
-- committed out of a parsed email draft (see parsed_email_drafts).
create type public.transaction_source as enum ('manual', 'email_parsed');

-- draft_status: lifecycle of a parsed_email_drafts row.
create type public.draft_status as enum ('pending_review', 'committed', 'discarded');

-- parse_method: which stage of the parsing pipeline produced a draft's lines.
create type public.parse_method as enum ('rule_based', 'llm', 'hybrid');
