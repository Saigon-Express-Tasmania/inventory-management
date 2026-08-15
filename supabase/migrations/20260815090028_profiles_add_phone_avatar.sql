-- Adds self-service profile fields. No RLS changes needed: the existing
-- "profiles_update_own_or_admin" policy (20260815090007) already covers
-- these columns, and enforce_profile_role_immutable only guards `role`.
alter table public.profiles
  add column phone text,
  add column avatar_url text;
