-- Extensions used throughout the schema:
--   pgcrypto  -> gen_random_uuid() for all primary keys
--   pg_trgm   -> trigram similarity search/matching on item names
--   citext    -> case-insensitive codes/SKUs
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists citext with schema extensions;

-- Holds privileged tables/functions that must never be reachable by anon or
-- authenticated roles directly (only via security-definer "trampoline"
-- functions in public, or the service_role key).
create schema if not exists private;

revoke all on schema private from public;
revoke all on schema private from anon;
revoke all on schema private from authenticated;
grant usage on schema private to service_role;
