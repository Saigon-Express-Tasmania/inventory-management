-- pg_trgm fuzzy search used by both the web item picker and the email
-- parsing pipeline's item matcher, so the matching logic lives in one place
-- instead of being duplicated in TypeScript.
create or replace function public.match_item_by_name(p_query text, p_limit int default 5)
returns table (item_id uuid, sku extensions.citext, name text, score real)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    i.id as item_id,
    i.sku,
    i.name,
    greatest(
      similarity(i.name, p_query),
      case when i.sku::text ilike (p_query || '%') then 1.0 else 0.0 end
    ) as score
  from public.items i
  where i.is_active
    and (i.name % p_query or i.sku::text ilike (p_query || '%'))
  order by score desc
  limit p_limit;
$$;

revoke all on function public.match_item_by_name(text, int) from public;
grant execute on function public.match_item_by_name(text, int) to authenticated, service_role;
