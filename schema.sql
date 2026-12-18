create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Developer' check (char_length(display_name) between 1 and 60),
  role text not null default 'member' check (role in ('member', 'moderator', 'admin')),
  created_at timestamptz not null default now()
);

create or replace function public.is_accentia_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role in ('moderator', 'admin')
  );
$$;

revoke all on function public.is_accentia_moderator() from public;
grant execute on function public.is_accentia_moderator() to anon, authenticated;

create or replace function public.create_accentia_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 60), ''), 'Developer')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.create_accentia_profile() from public, anon, authenticated;

drop trigger if exists on_accentia_auth_user_created on auth.users;
create trigger on_accentia_auth_user_created
  after insert on auth.users
  for each row execute procedure public.create_accentia_profile();

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  company text not null check (char_length(company) between 1 and 120),
  location text not null check (char_length(location) between 1 and 120),
  description text not null check (char_length(description) between 20 and 5000),
  tags text[] not null default '{}',
  experience_level text not null default 'Mid' check (experience_level in ('Junior', 'Mid', 'Senior')),
  category text not null default 'dev',
  apply_url text not null check (apply_url ~ '^https?://'),
  plan text not null default 'standard' check (plan in ('standard', 'featured')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.jobs drop constraint if exists jobs_category_check;
alter table public.jobs add constraint jobs_category_check
  check (category in (
    'ai', 'dev', 'devops', 'data', 'cyber', 'business', 'finance', 'healthcare',
    'education', 'marketing', 'sales', 'customer_service', 'design', 'engineering',
    'trades', 'hospitality', 'logistics', 'legal', 'admin_hr', 'public_service', 'other'
  ));

create index if not exists jobs_approved_created_idx on public.jobs (created_at desc) where status = 'approved';
create index if not exists jobs_employer_idx on public.jobs (employer_id, created_at desc);

create table if not exists public.saved_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  job_key text not null check (char_length(job_key) between 1 and 160),
  title text not null check (char_length(title) between 1 and 120),
  company text not null check (char_length(company) between 1 and 120),
  location text not null default '',
  description text not null default '',
  apply_url text not null check (apply_url ~ '^https?://'),
  category text not null default 'other',
  created_at timestamptz not null default now(),
  unique (user_id, job_key)
);

alter table public.saved_jobs add column if not exists category text not null default 'other';
alter table public.saved_jobs drop constraint if exists saved_jobs_category_check;
alter table public.saved_jobs add constraint saved_jobs_category_check
  check (category in (
    'ai', 'dev', 'devops', 'data', 'cyber', 'business', 'finance', 'healthcare',
    'education', 'marketing', 'sales', 'customer_service', 'design', 'engineering',
    'trades', 'hospitality', 'logistics', 'legal', 'admin_hr', 'public_service', 'other'
  ));

create index if not exists saved_jobs_user_created_idx on public.saved_jobs (user_id, created_at desc);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_title text not null check (char_length(role_title) between 1 and 120),
  company text not null check (char_length(company) between 1 and 120),
  status text not null default 'interested' check (status in ('interested', 'applied', 'interview', 'offer', 'rejected')),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists applications_user_created_idx on public.applications (user_id, created_at desc);

create table if not exists public.workspace_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  created_at timestamptz not null default now()
);

create index if not exists workspace_tasks_user_created_idx on public.workspace_tasks (user_id, created_at desc);

create table if not exists public.workspace_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default 'Untitled Note' check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 1200),
  created_at timestamptz not null default now()
);

create index if not exists workspace_notes_user_created_idx on public.workspace_notes (user_id, created_at desc);

create table if not exists public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 5 and 120),
  body text not null check (char_length(body) between 10 and 2000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists forum_posts_status_created_idx on public.forum_posts (status, created_at desc);

create table if not exists public.forum_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.forum_posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1200),
  status text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  created_at timestamptz not null default now()
);

create index if not exists forum_replies_post_created_idx on public.forum_replies (post_id, created_at);

create table if not exists public.forum_likes (
  post_id uuid not null references public.forum_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  job_id uuid references public.jobs (id) on delete cascade,
  post_id uuid references public.forum_posts (id) on delete cascade,
  reply_id uuid references public.forum_replies (id) on delete cascade,
  reason text not null check (char_length(reason) between 5 and 500),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  constraint content_reports_one_target check (
    num_nonnulls(job_id, post_id, reply_id) = 1
  )
);

create index if not exists content_reports_open_idx on public.content_reports (created_at desc) where status = 'open';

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

alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.saved_jobs enable row level security;
alter table public.applications enable row level security;
alter table public.workspace_tasks enable row level security;
alter table public.workspace_notes enable row level security;
alter table public.forum_posts enable row level security;
alter table public.forum_replies enable row level security;
alter table public.forum_likes enable row level security;
alter table public.content_reports enable row level security;
alter table public.moderation_audit_log enable row level security;

revoke all on public.profiles, public.jobs, public.saved_jobs, public.applications,
  public.workspace_tasks, public.workspace_notes, public.forum_posts, public.forum_replies,
  public.forum_likes, public.content_reports, public.moderation_audit_log from anon, authenticated;

grant select on public.profiles to anon, authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select on public.jobs to anon, authenticated;
grant insert (employer_id, title, company, location, description, tags, experience_level, category, apply_url)
  on public.jobs to authenticated;
grant update (title, company, location, description, tags, experience_level, category, apply_url)
  on public.jobs to authenticated;
grant select, delete on public.saved_jobs to authenticated;
grant insert (user_id, job_key, title, company, location, description, apply_url, category)
  on public.saved_jobs to authenticated;
grant select, delete on public.applications to authenticated;
grant insert (user_id, role_title, company, status, notes) on public.applications to authenticated;
grant update (role_title, company, status, notes) on public.applications to authenticated;
grant select, delete on public.workspace_tasks to authenticated;
grant insert (user_id, title, status) on public.workspace_tasks to authenticated;
grant update (title, status) on public.workspace_tasks to authenticated;
grant select, delete on public.workspace_notes to authenticated;
grant insert (user_id, title, body) on public.workspace_notes to authenticated;
grant update (title, body) on public.workspace_notes to authenticated;
grant select on public.forum_posts, public.forum_replies, public.forum_likes to anon, authenticated;
grant insert (author_id, title, body) on public.forum_posts to authenticated;
grant update (title, body) on public.forum_posts to authenticated;
grant insert (post_id, author_id, body) on public.forum_replies to authenticated;
grant insert (post_id, user_id) on public.forum_likes to authenticated;
grant delete on public.forum_likes to authenticated;
grant insert (reporter_id, job_id, post_id, reply_id, reason) on public.content_reports to authenticated;
grant select on public.content_reports to authenticated;
grant select on public.moderation_audit_log to authenticated;

drop policy if exists "Profiles are publicly readable" on public.profiles;
create policy "Profiles are publicly readable"
  on public.profiles for select to anon, authenticated using (true);

drop policy if exists "Users update their own display name" on public.profiles;
create policy "Users update their own display name"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Anyone can read approved jobs" on public.jobs;
create policy "Anyone can read approved jobs"
  on public.jobs for select to anon, authenticated using (status = 'approved');

drop policy if exists "Employers and moderators can read their jobs" on public.jobs;
create policy "Employers and moderators can read their jobs"
  on public.jobs for select to authenticated
  using (employer_id = (select auth.uid()) or (select public.is_accentia_moderator()));

drop policy if exists "Signed-in users submit jobs for review" on public.jobs;
create policy "Signed-in users submit jobs for review"
  on public.jobs for insert to authenticated
  with check (
    employer_id = (select auth.uid())
    and status = 'pending'
  );

drop policy if exists "Employers edit their pending jobs" on public.jobs;
create policy "Employers edit their pending jobs"
  on public.jobs for update to authenticated
  using (employer_id = (select auth.uid()) and status = 'pending')
  with check (employer_id = (select auth.uid()) and status = 'pending');

drop policy if exists "Users manage their saved jobs" on public.saved_jobs;
create policy "Users manage their saved jobs"
  on public.saved_jobs for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users manage their applications" on public.applications;
create policy "Users manage their applications"
  on public.applications for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users manage their workspace tasks" on public.workspace_tasks;
create policy "Users manage their workspace tasks"
  on public.workspace_tasks for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users manage their workspace notes" on public.workspace_notes;
create policy "Users manage their workspace notes"
  on public.workspace_notes for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Anyone can read approved forum posts" on public.forum_posts;
create policy "Anyone can read approved forum posts"
  on public.forum_posts for select to anon, authenticated using (status = 'approved');

drop policy if exists "Authors and moderators can read forum posts" on public.forum_posts;
create policy "Authors and moderators can read forum posts"
  on public.forum_posts for select to authenticated
  using (author_id = (select auth.uid()) or (select public.is_accentia_moderator()));

drop policy if exists "Signed-in users submit forum posts for review" on public.forum_posts;
create policy "Signed-in users submit forum posts for review"
  on public.forum_posts for insert to authenticated
  with check (author_id = (select auth.uid()) and status = 'pending');

drop policy if exists "Authors edit their pending forum posts" on public.forum_posts;
create policy "Authors edit their pending forum posts"
  on public.forum_posts for update to authenticated
  using (author_id = (select auth.uid()) and status = 'pending')
  with check (author_id = (select auth.uid()) and status = 'pending');

drop policy if exists "Anyone can read approved replies on approved posts" on public.forum_replies;
create policy "Anyone can read approved replies on approved posts"
  on public.forum_replies for select to anon, authenticated
  using (
    status = 'approved'
    and exists (
      select 1 from public.forum_posts p
      where p.id = post_id and p.status = 'approved'
    )
  );

drop policy if exists "Reply authors and moderators can read replies" on public.forum_replies;
create policy "Reply authors and moderators can read replies"
  on public.forum_replies for select to authenticated
  using (author_id = (select auth.uid()) or (select public.is_accentia_moderator()));

drop policy if exists "Signed-in users reply to approved posts" on public.forum_replies;
create policy "Signed-in users reply to approved posts"
  on public.forum_replies for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.forum_posts p
      where p.id = post_id and p.status = 'approved'
    )
  );

drop policy if exists "Read likes on visible posts" on public.forum_likes;
create policy "Read likes on visible posts"
  on public.forum_likes for select to anon, authenticated
  using (
    exists (
      select 1 from public.forum_posts p
      where p.id = post_id and p.status = 'approved'
    )
    or (select public.is_accentia_moderator())
  );

drop policy if exists "Users like visible posts once" on public.forum_likes;
create policy "Users like visible posts once"
  on public.forum_likes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.forum_posts p
      where p.id = post_id and p.status = 'approved'
    )
  );

drop policy if exists "Users remove their own likes" on public.forum_likes;
create policy "Users remove their own likes"
  on public.forum_likes for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users report content" on public.content_reports;
create policy "Users report content"
  on public.content_reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and status = 'open');

drop policy if exists "Moderators review reports" on public.content_reports;
create policy "Moderators review reports"
  on public.content_reports for select to authenticated
  using ((select public.is_accentia_moderator()));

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
  values (
    auth.uid(), p_kind, p_content_id, p_status, previous_status, p_status, reason_text
  );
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

revoke all on function public.moderate_accentia_content(text, uuid, text, text) from public;
revoke all on function public.moderate_accentia_content(text, uuid, text) from public;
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

revoke all on function public.resolve_accentia_report(uuid, text, text) from public;
revoke all on function public.resolve_accentia_report(uuid, text) from public;
grant execute on function public.resolve_accentia_report(uuid, text, text) to authenticated;
grant execute on function public.resolve_accentia_report(uuid, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'accentia-private-documents',
  'accentia-private-documents',
  false,
  26214400,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.oasis.opendocument.text',
    'text/plain',
    'image/jpeg',
    'image/png'
  ]
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.vault_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 255),
  is_folder boolean not null default false,
  storage_path text,
  size_bytes bigint not null default 0 check (size_bytes between 0 and 26214400),
  mime_type text,
  created_at timestamptz not null default now(),
  constraint vault_items_storage_consistency check (
    (is_folder and storage_path is null and size_bytes = 0 and mime_type is null)
    or (not is_folder and storage_path is not null and split_part(storage_path, '/', 1) = user_id::text)
  )
);

create index if not exists vault_items_user_created_idx on public.vault_items (user_id, created_at desc);
alter table public.vault_items enable row level security;
revoke all on public.vault_items from anon, authenticated;
grant select, delete on public.vault_items to authenticated;
grant insert (id, user_id, name, is_folder, storage_path, size_bytes, mime_type)
  on public.vault_items to authenticated;

drop policy if exists "Users manage their own vault items" on public.vault_items;
create policy "Users manage their own vault items"
  on public.vault_items for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users read their private Accentia documents" on storage.objects;
create policy "Users read their private Accentia documents"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'accentia-private-documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Users upload their private Accentia documents" on storage.objects;
create policy "Users upload their private Accentia documents"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'accentia-private-documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Users delete their private Accentia documents" on storage.objects;
create policy "Users delete their private Accentia documents"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'accentia-private-documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  email_replies boolean not null default false,
  email_application_reminders boolean not null default false,
  job_digest_frequency text not null default 'off'
    check (job_digest_frequency in ('off', 'daily', 'weekly', 'instant')),
  job_categories text[] not null default array[
    'ai', 'dev', 'devops', 'data', 'cyber', 'business', 'finance', 'healthcare',
    'education', 'marketing', 'sales', 'customer_service', 'design', 'engineering',
    'trades', 'hospitality', 'logistics', 'legal', 'admin_hr', 'public_service', 'other'
  ],
  job_location text not null default '' check (char_length(job_location) <= 120),
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences
  alter column job_categories set default array[
    'ai', 'dev', 'devops', 'data', 'cyber', 'business', 'finance', 'healthcare',
    'education', 'marketing', 'sales', 'customer_service', 'design', 'engineering',
    'trades', 'hospitality', 'logistics', 'legal', 'admin_hr', 'public_service', 'other'
  ];

alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from anon, authenticated;
grant select on public.notification_preferences to authenticated;
grant insert (user_id, email_replies, email_application_reminders, job_digest_frequency, job_categories, job_location)
  on public.notification_preferences to authenticated;
grant update (email_replies, email_application_reminders, job_digest_frequency, job_categories, job_location)
  on public.notification_preferences to authenticated;

drop policy if exists "Users manage their own notification preferences" on public.notification_preferences;
create policy "Users manage their own notification preferences"
  on public.notification_preferences for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

insert into public.notification_preferences (user_id)
select id from public.profiles
on conflict (user_id) do nothing;

create or replace function public.create_accentia_notification_preferences()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.create_accentia_notification_preferences() from public, anon, authenticated;
drop trigger if exists on_accentia_profile_created_preferences on public.profiles;
create trigger on_accentia_profile_created_preferences
  after insert on public.profiles
  for each row execute procedure public.create_accentia_notification_preferences();

create table if not exists public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_type text not null check (event_type in ('forum_reply', 'job_match', 'application_reminder')),
  payload jsonb not null default '{}'::jsonb,
  scheduled_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  dedupe_key text not null unique
);

create index if not exists notification_outbox_pending_idx
  on public.notification_outbox (scheduled_at, created_at)
  where sent_at is null;
alter table public.notification_outbox enable row level security;
revoke all on public.notification_outbox from public, anon, authenticated;
grant select, insert, update on public.notification_outbox to service_role;

create or replace function public.touch_accentia_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.touch_accentia_updated_at() from public, anon, authenticated;
drop trigger if exists applications_touch_updated_at on public.applications;
create trigger applications_touch_updated_at
  before update on public.applications
  for each row execute procedure public.touch_accentia_updated_at();
drop trigger if exists notification_preferences_touch_updated_at on public.notification_preferences;
create trigger notification_preferences_touch_updated_at
  before update on public.notification_preferences
  for each row execute procedure public.touch_accentia_updated_at();

create or replace function public.queue_accentia_reply_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author uuid;
begin
  if new.status <> 'approved' or old.status = 'approved' then
    return new;
  end if;

  select author_id into post_author
  from public.forum_posts
  where id = new.post_id;

  if post_author is null or post_author = new.author_id then
    return new;
  end if;

  insert into public.notification_outbox (user_id, event_type, payload, dedupe_key)
  select post_author, 'forum_reply',
    jsonb_build_object('post_id', new.post_id, 'reply_id', new.id),
    'forum-reply:' || new.id::text
  from public.notification_preferences
  where user_id = post_author and email_replies
  on conflict (dedupe_key) do nothing;

  return new;
end;
$$;

revoke all on function public.queue_accentia_reply_notification() from public, anon, authenticated;
drop trigger if exists on_accentia_reply_approved_notification on public.forum_replies;
create trigger on_accentia_reply_approved_notification
  after update of status on public.forum_replies
  for each row execute procedure public.queue_accentia_reply_notification();

create or replace function public.queue_accentia_job_match_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  preference record;
  delivery_time timestamptz;
begin
  if new.status <> 'approved' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'approved' then
      return new;
    end if;
  end if;

  for preference in
    select user_id, job_digest_frequency
    from public.notification_preferences
    where job_digest_frequency <> 'off'
      and new.category = any(job_categories)
      and (job_location = '' or new.location ilike '%' || job_location || '%')
      and user_id <> new.employer_id
  loop
    delivery_time := case preference.job_digest_frequency
      when 'instant' then now()
      when 'daily' then date_trunc('day', now()) + interval '1 day 9 hours'
      else date_trunc('week', now()) + interval '1 week 9 hours'
    end;

    insert into public.notification_outbox (user_id, event_type, payload, scheduled_at, dedupe_key)
    values (
      preference.user_id,
      'job_match',
      jsonb_build_object('job_id', new.id),
      delivery_time,
      'job-match:' || preference.user_id::text || ':' || new.id::text
    )
    on conflict (dedupe_key) do nothing;
  end loop;

  return new;
end;
$$;

revoke all on function public.queue_accentia_job_match_notifications() from public, anon, authenticated;
drop trigger if exists on_accentia_job_approved_notification on public.jobs;
create trigger on_accentia_job_approved_notification
  after insert or update of status on public.jobs
  for each row execute procedure public.queue_accentia_job_match_notifications();

create or replace function public.queue_accentia_weekly_application_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  queued_count integer;
  week_key text := to_char(date_trunc('week', now()), 'IYYY-IW');
begin
  insert into public.notification_outbox (user_id, event_type, payload, scheduled_at, dedupe_key)
  select
    a.user_id,
    'application_reminder',
    jsonb_build_object('application_ids', jsonb_agg(a.id)),
    now(),
    'application-reminder:' || a.user_id::text || ':' || week_key
  from public.applications a
  join public.notification_preferences p on p.user_id = a.user_id
  where p.email_application_reminders
    and a.status in ('applied', 'interview')
    and a.updated_at <= now() - interval '7 days'
  group by a.user_id
  on conflict (dedupe_key) do nothing;

  get diagnostics queued_count = row_count;
  return queued_count;
end;
$$;

revoke all on function public.queue_accentia_weekly_application_reminders() from public, anon, authenticated;
grant execute on function public.queue_accentia_weekly_application_reminders() to service_role;

create table if not exists public.accentia_rate_limits (
  action text not null check (action in (
    'jobs-feed', 'contact', 'jobs', 'content_reports', 'forum_posts', 'forum_replies'
  )),
  subject_key text not null check (char_length(subject_key) between 1 and 128),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0),
  primary key (action, subject_key)
);

alter table public.accentia_rate_limits enable row level security;
revoke all on public.accentia_rate_limits from public, anon, authenticated;

create or replace function public.consume_accentia_rate_limit(
  p_action text,
  p_subject_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  window_start timestamptz;
  resulting_count integer;
begin
  if p_action is null
    or p_action not in ('jobs-feed', 'contact', 'jobs', 'content_reports', 'forum_posts', 'forum_replies')
    or p_subject_key is null
    or char_length(p_subject_key) not between 1 and 128
    or p_limit is null
    or p_limit not between 1 and 10000
    or p_window_seconds is null
    or p_window_seconds not between 1 and 86400 then
    raise exception 'Invalid rate-limit parameters';
  end if;

  window_start := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );

  insert into public.accentia_rate_limits (action, subject_key, window_started_at, request_count)
  values (p_action, p_subject_key, window_start, 1)
  on conflict (action, subject_key) do update
  set window_started_at = excluded.window_started_at,
      request_count = case
        when public.accentia_rate_limits.window_started_at = excluded.window_started_at
          then public.accentia_rate_limits.request_count + 1
        else 1
      end
  where public.accentia_rate_limits.window_started_at < excluded.window_started_at
     or (
       public.accentia_rate_limits.window_started_at = excluded.window_started_at
       and public.accentia_rate_limits.request_count < p_limit
     )
  returning request_count into resulting_count;

  return found;
end;
$$;

revoke all on function public.consume_accentia_rate_limit(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_accentia_rate_limit(text, text, integer, integer)
  to service_role;

create or replace function public.enforce_accentia_submission_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid;
  actor_field text;
  action_limit integer;
begin
  actor_field := case tg_table_name
    when 'jobs' then 'employer_id'
    when 'content_reports' then 'reporter_id'
    when 'forum_posts' then 'author_id'
    when 'forum_replies' then 'author_id'
  end;
  actor_id := coalesce(auth.uid(), nullif(to_jsonb(new) ->> actor_field, '')::uuid);
  action_limit := case tg_table_name
    when 'jobs' then 5
    when 'content_reports' then 10
    when 'forum_posts' then 5
    when 'forum_replies' then 20
  end;

  if actor_id is null or action_limit is null then
    raise exception 'Unable to apply Accentia submission rate limit';
  end if;
  if not public.consume_accentia_rate_limit(tg_table_name, actor_id::text, action_limit, 3600) then
    raise exception 'Too many Accentia submissions. Please try again later.';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_accentia_submission_rate_limit() from public, anon, authenticated;

drop trigger if exists limit_accentia_job_submissions on public.jobs;
create trigger limit_accentia_job_submissions
  before insert on public.jobs
  for each row execute procedure public.enforce_accentia_submission_rate_limit();

drop trigger if exists limit_accentia_content_reports on public.content_reports;
create trigger limit_accentia_content_reports
  before insert on public.content_reports
  for each row execute procedure public.enforce_accentia_submission_rate_limit();

drop trigger if exists limit_accentia_forum_posts on public.forum_posts;
create trigger limit_accentia_forum_posts
  before insert on public.forum_posts
  for each row execute procedure public.enforce_accentia_submission_rate_limit();

drop trigger if exists limit_accentia_forum_replies on public.forum_replies;
create trigger limit_accentia_forum_replies
  before insert on public.forum_replies
  for each row execute procedure public.enforce_accentia_submission_rate_limit();

create table if not exists public.external_job_feed_cache (
  feed_key text primary key check (feed_key = 'remoteok'),
  payload jsonb not null default '[]'::jsonb,
  fetched_at timestamptz,
  refresh_lock_until timestamptz
);

create table if not exists public.external_job_feed_hidden (
  feed_key text not null default 'remoteok' check (feed_key = 'remoteok'),
  external_job_id text not null check (char_length(external_job_id) between 1 and 160),
  hidden_by uuid not null references public.profiles (id),
  hidden_at timestamptz not null default now(),
  primary key (feed_key, external_job_id)
);

insert into public.external_job_feed_cache (feed_key)
values ('remoteok')
on conflict (feed_key) do nothing;

alter table public.external_job_feed_cache enable row level security;
revoke all on public.external_job_feed_cache from public, anon, authenticated;
grant select, insert, update on public.external_job_feed_cache to service_role;

alter table public.external_job_feed_hidden enable row level security;
revoke all on public.external_job_feed_hidden from public, anon, authenticated;
grant select on public.external_job_feed_hidden to service_role;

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

create or replace function public.claim_accentia_job_feed_refresh(p_lock_seconds integer default 30)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  claimed boolean;
begin
  if p_lock_seconds is null or p_lock_seconds not between 5 and 120 then
    raise exception 'Invalid feed refresh lock duration';
  end if;

  update public.external_job_feed_cache
  set refresh_lock_until = clock_timestamp() + make_interval(secs => p_lock_seconds)
  where feed_key = 'remoteok'
    and (refresh_lock_until is null or refresh_lock_until < clock_timestamp())
  returning true into claimed;

  return coalesce(claimed, false);
end;
$$;

revoke all on function public.claim_accentia_job_feed_refresh(integer) from public, anon, authenticated;
grant execute on function public.claim_accentia_job_feed_refresh(integer) to service_role;

create table if not exists public.contact_inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 254),
  subject text not null check (subject in (
    'General Inquiry', 'Vault Support', 'Job Board', 'Partnership', 'Urgent Support'
  )),
  message text not null check (char_length(message) between 10 and 5000),
  priority text not null check (priority in ('normal', 'urgent')),
  status text not null default 'new' check (status in ('new', 'in_progress', 'closed')),
  email_delivery_status text not null default 'not_needed'
    check (email_delivery_status in ('not_needed', 'pending', 'not_configured', 'sent', 'failed')),
  created_at timestamptz not null default now()
);

create index if not exists contact_inquiries_new_created_idx
  on public.contact_inquiries (created_at desc) where status = 'new';

alter table public.contact_inquiries enable row level security;
revoke all on public.contact_inquiries from public, anon, authenticated;
grant select, insert, update on public.contact_inquiries to service_role;
