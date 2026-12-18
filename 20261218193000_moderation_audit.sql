create table if not exists public.moderation_audit_log (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid references public.profiles (id) on delete set null,
  content_kind text not null check (content_kind in ('job', 'post', 'reply', 'report', 'external_job')),
  content_id uuid,
  external_id text,
  action text not null,
  previous_status text,
  new_status text not null,
  reason text not null default '' check (char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  constraint moderation_audit_log_one_target check (num_nonnulls(content_id, external_id) = 1)
);

create index if not exists moderation_audit_log_created_idx
  on public.moderation_audit_log (created_at desc);
create index if not exists moderation_audit_log_target_idx
  on public.moderation_audit_log (content_kind, content_id, created_at desc)
  where content_id is not null;

alter table public.moderation_audit_log enable row level security;
revoke all on public.moderation_audit_log from public, anon, authenticated;
grant select on public.moderation_audit_log to authenticated;

drop policy if exists "Moderators read moderation audit history" on public.moderation_audit_log;
create policy "Moderators read moderation audit history"
  on public.moderation_audit_log for select to authenticated
  using ((select public.is_accentia_moderator()));

create or replace function public.moderate_accentia_content(
  p_kind text,
  p_content_id uuid,
  p_status text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_status text;
  reason_text text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_accentia_moderator() then
    raise exception 'Moderator access required';
  end if;
  if p_content_id is null or char_length(reason_text) > 500 then
    raise exception 'Invalid moderation action';
  end if;
  if p_status in ('rejected', 'hidden', 'closed') and char_length(reason_text) < 5 then
    raise exception 'A reason of at least five characters is required for this action';
  end if;

  if p_kind = 'job' and p_status in ('approved', 'rejected', 'closed') then
    select status into previous_status from public.jobs where id = p_content_id for update;
    if not found then raise exception 'Content not found'; end if;
    update public.jobs set status = p_status, updated_at = now() where id = p_content_id;
  elsif p_kind = 'post' and p_status in ('approved', 'hidden') then
    select status into previous_status from public.forum_posts where id = p_content_id for update;
    if not found then raise exception 'Content not found'; end if;
    update public.forum_posts set status = p_status, updated_at = now() where id = p_content_id;
  elsif p_kind = 'reply' and p_status in ('approved', 'hidden') then
    select status into previous_status from public.forum_replies where id = p_content_id for update;
    if not found then raise exception 'Content not found'; end if;
    update public.forum_replies set status = p_status where id = p_content_id;
  else
    raise exception 'Invalid moderation action';
  end if;

  if p_kind = 'job' and p_status = 'closed' then
    delete from public.saved_jobs where job_key = 'accentia-' || p_content_id::text;
  end if;

  insert into public.moderation_audit_log (
    moderator_id, content_kind, content_id, action, previous_status, new_status, reason
  )
  values (auth.uid(), p_kind, p_content_id, p_status, previous_status, p_status, reason_text);
end;
$$;

create or replace function public.moderate_accentia_content(
  p_kind text,
  p_content_id uuid,
  p_status text
)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.moderate_accentia_content(
    p_kind, p_content_id, p_status, 'Legacy moderation action (no note supplied).'
  );
$$;

revoke all on function public.moderate_accentia_content(text, uuid, text, text) from public, anon;
revoke all on function public.moderate_accentia_content(text, uuid, text) from public, anon;
grant execute on function public.moderate_accentia_content(text, uuid, text, text) to authenticated;
grant execute on function public.moderate_accentia_content(text, uuid, text) to authenticated;

create or replace function public.resolve_accentia_report(
  p_report_id uuid,
  p_status text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_status text;
  reason_text text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_accentia_moderator() then
    raise exception 'Moderator access required';
  end if;
  if p_report_id is null or p_status not in ('resolved', 'dismissed')
    or char_length(reason_text) < 5 or char_length(reason_text) > 500 then
    raise exception 'Invalid report status';
  end if;
  select status into previous_status from public.content_reports where id = p_report_id for update;
  if not found then raise exception 'Report not found'; end if;
  update public.content_reports set status = p_status where id = p_report_id;
  insert into public.moderation_audit_log (
    moderator_id, content_kind, content_id, action, previous_status, new_status, reason
  )
  values (auth.uid(), 'report', p_report_id, p_status, previous_status, p_status, reason_text);
end;
$$;

create or replace function public.resolve_accentia_report(p_report_id uuid, p_status text)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.resolve_accentia_report(
    p_report_id, p_status, 'Legacy moderation action (no note supplied).'
  );
$$;

revoke all on function public.resolve_accentia_report(uuid, text, text) from public, anon;
revoke all on function public.resolve_accentia_report(uuid, text) from public, anon;
grant execute on function public.resolve_accentia_report(uuid, text, text) to authenticated;
grant execute on function public.resolve_accentia_report(uuid, text) to authenticated;

create or replace function public.moderate_accentia_external_job(
  p_external_job_id text,
  p_hidden boolean,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  external_id text := btrim(p_external_job_id);
  previous_status text;
  reason_text text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_accentia_moderator() then
    raise exception 'Moderator access required';
  end if;
  if p_hidden is null or external_id is null
    or char_length(external_id) not between 1 and 160
    or char_length(reason_text) > 500 then
    raise exception 'Invalid external job ID or action';
  end if;
  if p_hidden and char_length(reason_text) < 5 then
    raise exception 'A reason of at least five characters is required to hide a listing';
  end if;
  select case when exists (
    select 1 from public.external_job_feed_hidden
    where feed_key = 'remoteok' and external_job_id = external_id
  ) then 'hidden' else 'visible' end
  into previous_status;

  if p_hidden then
    insert into public.external_job_feed_hidden (feed_key, external_job_id, hidden_by)
    values ('remoteok', external_id, auth.uid())
    on conflict (feed_key, external_job_id) do update
      set hidden_by = excluded.hidden_by, hidden_at = now();

    update public.external_job_feed_cache
    set payload = coalesce(
      (
        select jsonb_agg(job)
        from jsonb_array_elements(payload) as jobs(job)
        where job ->> 'id' is distinct from external_id
      ),
      '[]'::jsonb
    )
    where feed_key = 'remoteok';
    delete from public.saved_jobs where job_key = 'external-' || external_id;
  else
    delete from public.external_job_feed_hidden
    where feed_key = 'remoteok' and external_job_id = external_id;
  end if;

  insert into public.moderation_audit_log (
    moderator_id, content_kind, external_id, action, previous_status, new_status, reason
  )
  values (
    auth.uid(), 'external_job', external_id,
    case when p_hidden then 'hidden' else 'restored' end,
    previous_status, case when p_hidden then 'hidden' else 'visible' end, reason_text
  );
end;
$$;

create or replace function public.moderate_accentia_external_job(
  p_external_job_id text,
  p_hidden boolean default true
)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.moderate_accentia_external_job(
    p_external_job_id, p_hidden, 'Legacy moderation action (no note supplied).'
  );
$$;

revoke all on function public.moderate_accentia_external_job(text, boolean, text) from public, anon;
revoke all on function public.moderate_accentia_external_job(text, boolean) from public, anon;
grant execute on function public.moderate_accentia_external_job(text, boolean, text) to authenticated;
grant execute on function public.moderate_accentia_external_job(text, boolean) to authenticated;
