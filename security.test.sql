begin;

select plan(29);

select ok(
  to_regclass('public.moderation_audit_log') is not null,
  'moderation actions have an audit table'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.moderation_audit_log'::regclass),
  'moderation audit history has row-level security enabled'
);
select ok(
  not has_table_privilege('anon', 'public.moderation_audit_log', 'select'),
  'anonymous users cannot read moderation audit history'
);
select ok(
  not has_table_privilege('authenticated', 'public.moderation_audit_log', 'insert'),
  'signed-in users cannot forge moderation audit rows'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'moderation_audit_log'
      and policyname = 'Moderators read moderation audit history'
  ),
  'audit history is restricted by a moderator-only policy'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.saved_jobs'::regclass),
  'saved jobs enforce row-level security'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.applications'::regclass),
  'applications enforce row-level security'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.workspace_tasks'::regclass),
  'workspace tasks enforce row-level security'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.workspace_notes'::regclass),
  'workspace notes enforce row-level security'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.vault_items'::regclass),
  'Vault metadata enforces row-level security'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.notification_preferences'::regclass),
  'notification preferences enforce row-level security'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'saved_jobs'
      and policyname = 'Users manage their saved jobs'
      and qual ilike '%auth.uid%'
      and with_check ilike '%auth.uid%'
  ),
  'users can only manage their own saved roles'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'applications'
      and policyname = 'Users manage their applications'
      and qual ilike '%auth.uid%'
      and with_check ilike '%auth.uid%'
  ),
  'users can only manage their own applications'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'workspace_tasks'
      and policyname = 'Users manage their workspace tasks'
      and qual ilike '%auth.uid%'
      and with_check ilike '%auth.uid%'
  ),
  'users can only manage their own workspace tasks'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'workspace_notes'
      and policyname = 'Users manage their workspace notes'
      and qual ilike '%auth.uid%'
      and with_check ilike '%auth.uid%'
  ),
  'users can only manage their own workspace notes'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'vault_items'
      and policyname = 'Users manage their own vault items'
      and qual ilike '%auth.uid%'
      and with_check ilike '%auth.uid%'
  ),
  'users can only manage their own Vault metadata'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'notification_preferences'
      and policyname = 'Users manage their own notification preferences'
      and qual ilike '%auth.uid%'
      and with_check ilike '%auth.uid%'
  ),
  'users can only manage their own notification preferences'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'jobs'
      and policyname = 'Signed-in users submit jobs for review'
      and with_check ilike '%auth.uid%'
      and with_check ilike '%pending%'
  ),
  'employers can submit only their own pending job listings'
);
select ok(
  not has_table_privilege('anon', 'public.jobs', 'insert'),
  'anonymous visitors cannot create job listings'
);
select ok(
  has_function_privilege(
    'authenticated',
    'public.moderate_accentia_content(text,uuid,text,text)',
    'execute'
  ),
  'authenticated clients can request moderation through the guarded RPC'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.moderate_accentia_content(text,uuid,text,text)',
    'execute'
  ),
  'anonymous clients cannot execute the moderation RPC'
);
select ok(
  exists (
    select 1 from pg_proc
    where oid = 'public.moderate_accentia_content(text,uuid,text,text)'::regprocedure
      and prosecdef
      and prosrc ilike '%is_accentia_moderator%'
      and prosrc ilike '%moderation_audit_log%'
  ),
  'content moderation checks moderator role and records the action'
);
select ok(
  exists (
    select 1 from pg_proc
    where oid = 'public.resolve_accentia_report(uuid,text,text)'::regprocedure
      and prosecdef
      and prosrc ilike '%is_accentia_moderator%'
      and prosrc ilike '%moderation_audit_log%'
  ),
  'report resolution checks moderator role and records the action'
);
select ok(
  exists (
    select 1 from pg_proc
    where oid = 'public.moderate_accentia_external_job(text,boolean,text)'::regprocedure
      and prosecdef
      and prosrc ilike '%is_accentia_moderator%'
      and prosrc ilike '%moderation_audit_log%'
  ),
  'external listing moderation checks moderator role and records the action'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.jobs'::regclass
      and tgname = 'limit_accentia_job_submissions'
      and tgenabled <> 'D'
  ),
  'job submissions have an enabled rate-limit trigger'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.forum_posts'::regclass
      and tgname = 'limit_accentia_forum_posts'
      and tgenabled <> 'D'
  ),
  'forum posts have an enabled rate-limit trigger'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.forum_replies'::regclass
      and tgname = 'limit_accentia_forum_replies'
      and tgenabled <> 'D'
  ),
  'forum replies have an enabled rate-limit trigger'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.content_reports'::regclass
      and tgname = 'limit_accentia_content_reports'
      and tgenabled <> 'D'
  ),
  'content reports have an enabled rate-limit trigger'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.external_job_feed_hidden'::regclass)
    and not has_table_privilege('anon', 'public.external_job_feed_hidden', 'select'),
  'external job hide records are private to the Edge Function'
);

select * from finish();
rollback;
