-- Service-role-only debug/cost-tracking log of raw parsing pipeline
-- request/response payloads. Never exposed to anon/authenticated -- there
-- are intentionally no RLS policies or grants to those roles below.
create table private.email_parse_log (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid references public.parsed_email_drafts (id) on delete set null,
  stage public.parse_method not null,
  request_payload jsonb,
  response_payload jsonb,
  latency_ms int,
  created_at timestamptz not null default timezone('utc', now())
);

alter table private.email_parse_log enable row level security;

revoke all on private.email_parse_log from public, anon, authenticated;
grant all on private.email_parse_log to service_role;
