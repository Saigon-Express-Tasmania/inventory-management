create policy "drafts_select_by_warehouse_access"
  on public.parsed_email_drafts
  for select
  to authenticated
  using (public.is_admin() or public.has_warehouse_access(warehouse_id));

create policy "drafts_insert_by_warehouse_access"
  on public.parsed_email_drafts
  for insert
  to authenticated
  with check (
    (public.is_admin() or public.has_warehouse_access(warehouse_id))
    and created_by = auth.uid()
  );

-- Committing a draft (status -> 'committed') only happens through
-- commit_parsed_draft(); this policy lets a reviewer edit/discard a draft
-- while it's still pending, but not flip it to 'committed' directly.
create policy "drafts_update_while_pending"
  on public.parsed_email_drafts
  for update
  to authenticated
  using (public.is_admin() or public.has_warehouse_access(warehouse_id))
  with check (
    (public.is_admin() or public.has_warehouse_access(warehouse_id))
    and status <> 'committed'
  );

create policy "drafts_delete_admin_or_author_while_pending"
  on public.parsed_email_drafts
  for delete
  to authenticated
  using (
    status = 'pending_review'
    and (public.is_admin() or created_by = auth.uid())
  );

revoke all on public.parsed_email_drafts from anon, authenticated;
grant select, insert, update, delete on public.parsed_email_drafts to authenticated;
grant all on public.parsed_email_drafts to service_role;

create policy "draft_lines_select_via_parent"
  on public.parsed_email_draft_lines
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.parsed_email_drafts d
      where d.id = parsed_email_draft_lines.draft_id
        and (public.is_admin() or public.has_warehouse_access(d.warehouse_id))
    )
  );

create policy "draft_lines_insert_via_parent"
  on public.parsed_email_draft_lines
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.parsed_email_drafts d
      where d.id = parsed_email_draft_lines.draft_id
        and (public.is_admin() or public.has_warehouse_access(d.warehouse_id))
    )
  );

create policy "draft_lines_update_via_parent_while_pending"
  on public.parsed_email_draft_lines
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.parsed_email_drafts d
      where d.id = parsed_email_draft_lines.draft_id
        and d.status = 'pending_review'
        and (public.is_admin() or public.has_warehouse_access(d.warehouse_id))
    )
  )
  with check (
    exists (
      select 1
      from public.parsed_email_drafts d
      where d.id = parsed_email_draft_lines.draft_id
        and d.status = 'pending_review'
        and (public.is_admin() or public.has_warehouse_access(d.warehouse_id))
    )
  );

create policy "draft_lines_delete_via_parent_while_pending"
  on public.parsed_email_draft_lines
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.parsed_email_drafts d
      where d.id = parsed_email_draft_lines.draft_id
        and d.status = 'pending_review'
        and (public.is_admin() or public.has_warehouse_access(d.warehouse_id))
    )
  );

revoke all on public.parsed_email_draft_lines from anon, authenticated;
grant select, insert, update, delete on public.parsed_email_draft_lines to authenticated;
grant all on public.parsed_email_draft_lines to service_role;
