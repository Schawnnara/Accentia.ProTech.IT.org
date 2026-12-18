# Accentia backend setup

Accentia now has an optional Supabase backend for email/password accounts, shared approved job listings, saved roles, application tracking, private workspace data, and the developer forum. The website remains usable as a local demo until a Supabase project is configured.

## 1. Create a Supabase project

1. Create a project at [supabase.com](https://supabase.com/).
2. In **Project Settings → API**, copy the **Project URL** and the **publishable/anon key**.
3. Open `supabase-config.js` and set those two values:

   ```js
   window.ACCENTIA_SUPABASE_CONFIG = {
     url: 'https://YOUR-PROJECT.supabase.co',
     anonKey: 'YOUR_PUBLIC_ANON_KEY'
   };
   ```

   The anon key is designed to be used in a browser. Never put a `service_role` or secret key in this file or in website JavaScript. Row Level Security is the protection boundary.

4. For a new project only, in **SQL Editor** run the contents of `supabase/schema.sql`. Existing projects should apply only the newer migration files, not rerun the full schema.
5. In **Authentication → URL Configuration**, set the Site URL to your deployed HTTPS site. Add local development and production addresses to the redirect URL allow-list, for example:

   - `http://localhost:8000/**`
   - `https://your-domain.example/**`

6. Under **Authentication → Providers → Email**, keep email confirmation enabled for sign-up.
7. Keep schema changes in `supabase/migrations/`. After linking the project with the Supabase CLI, review the pending migration list and use `supabase db push` to apply changes. The current migration adds the moderator audit trail and reasoned moderation RPCs.

## 2. Run Accentia locally

Do not open the page using a `file:///` URL when testing authentication. Serve the project folder over HTTP instead:

```powershell
Set-Location 'C:\path\to\Accentia Final Run (Hopefully)'
python -m http.server 8000
```

Then open `http://localhost:8000`. Keep the terminal running while you test.

The frontend is split across `index.html`, `styles.css`, `app.js`, and `supabase-config.js`. Keep these files together in the site root and deploy all four; the HTML loads the stylesheet and application script by relative path.

## 3. Test the first three backend parts

1. Sign up with an email address and confirm the email if prompted.
2. Log in and submit a developer discussion or a job listing.
3. New forum posts, replies, and listings enter the `pending` state; they are not automatically made public.
4. Open **Table Editor** in Supabase and inspect the `forum_posts`, `forum_replies`, `jobs`, `saved_jobs`, `applications`, `workspace_tasks`, `workspace_notes`, and `content_reports` tables. Only approved listings and discussions are public. Users can access only their own saved roles, applications, tasks, and notes.
5. To appoint a moderator, find the account in **Authentication → Users**, copy its UUID, and run this as the project owner:

   ```sql
   update public.profiles
   set role = 'moderator'
   where id = 'AUTH_USER_UUID';
   ```

   Moderators can review and approve/reject pending employer jobs on **Find Work**, close approved Accentia listings, and hide external-feed listings from Accentia. Closing/hiding removes the role from search results and saved roles but does not delete the upstream job or its historical record. The `jobs-feed` function filters moderator-hidden external listings from its cache and future refreshes.

6. Workspace → **Moderation** is visible only to moderators/admins. It reviews pending jobs, forum discussions, and replies; resolves or dismisses open reports; and shows recent recorded actions. Reject/hide/close actions and report decisions require a moderator note. Database RPCs enforce moderator access and write audit records, so hiding controls in the browser is not the security boundary.

## 4. Private Vault files and notification preferences

The updated schema creates a private `accentia-private-documents` Storage bucket. It accepts PDF, DOC/DOCX, ODT, TXT, JPG, and PNG files up to 25 MB. Each object path starts with its owner's Auth user ID, and Storage policies allow only that signed-in owner to list, upload, download, or delete their files. The Vault creates short-lived signed download links after checking the signed-in user's access.

The Vault's demo mode still stores only file names and sizes in the browser; it does not upload file contents. With Supabase configured, sign in before uploading. On an existing project, apply pending migrations before testing cloud uploads.

The Workspace **Notifications** tab saves per-account preferences for approved forum replies, weekly reminders for applications marked Applied or Interview, and matching jobs by category/location and frequency. New accounts start with email alerts off; users explicitly opt in.

The schema queues approved-reply and matching-job events in `notification_outbox`. Weekly application reminders can be queued by calling `public.queue_accentia_weekly_application_reminders()` from a trusted scheduled job. The outbox is not readable by browser users.

**Email delivery is not active yet.** No email provider has been selected or configured, and no notification dispatcher or schedule is deployed. Preferences and the secure queue are groundwork only; no notification emails will be sent until a provider, server-side delivery function, and scheduler are configured. Never put provider credentials in `supabase-config.js`.

Email-provider selection, Auth email delivery, and notification delivery are intentionally outside the current work. Password recovery and email-confirmation flows must be verified after a transactional email provider is selected.

Job listings now support technology, business, finance, healthcare, education, marketing, sales, customer service, design, engineering, skilled trades, hospitality, logistics, legal, administration/HR, public service/nonprofit, and other roles. Apply the updated schema before submitting listings in these categories. Existing notification preferences are preserved; users can select additional industries in Workspace → Notifications. The connected RemoteOK and Jobicy feeds provide live external roles, and employers can submit roles in other industries for moderator approval. The Find Work page does not substitute sample jobs when feeds are unavailable, so an empty result may mean the feed function is not deployed or no approved listings are available.

## 5. Cached jobs feed, abuse limits, and contact messages

The browser no longer calls job sources directly. The `jobs-feed` Edge Function combines real RemoteOK and Jobicy listings, caches normalized results in `external_job_feed_cache` for 15 minutes, retains cached results if one source is unavailable, and refreshes the cache on demand. Jobicy is credited on each listing and its original listing URL is used for applications. The Find Work page supports searches across the loaded results by role, industry, and location; the location field can match countries, cities, or remote eligibility. The **Refresh** button explicitly bypasses the cache age check; concurrent refreshes share the database lock, and requests remain rate-limited. The `contact` Edge Function validates and stores inquiries in `contact_inquiries`; the table is not readable from browser roles. Urgent inquiries are forwarded only when the optional Resend settings below are configured.

The schema also applies database-side per-account hourly limits: 5 job posts, 10 content reports, 5 forum posts, and 20 forum replies. Edge Functions apply hashed-IP limits of 60 job-feed requests per 10 minutes and 5 contact messages per hour. Raw IP addresses are not stored.

The per-account submission limits are enforced by database triggers and cannot be bypassed by editing the browser. CAPTCHA is not active: choose a provider first, then configure its site/secret keys in the provider and Supabase Auth dashboard. Keep Supabase Auth's built-in request limits enabled and review them before opening sign-up broadly.

After initializing a new project with `supabase/schema.sql`, or applying pending migrations to an existing project:

1. Install the Supabase CLI if it is not already available, then authenticate and link the existing project:

   ```powershell
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   ```

2. Set a private rate-limit salt and the exact site origins that are allowed to call the functions. Include your production HTTPS origin and any local HTTP development origin:

   ```powershell
   $rateLimitSalt = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
   supabase secrets set "RATE_LIMIT_SALT=$rateLimitSalt" "ACCENTIA_ALLOWED_ORIGINS=http://127.0.0.1:5500,https://accentia.example"
   ```

   Replace `https://accentia.example` with Accentia's real domain. Do not commit or share the generated salt.
   The functions allow only the built-in localhost development origins until `ACCENTIA_ALLOWED_ORIGINS` is set. Add the exact production origin (scheme and host, no page path) before relying on the job feed from the deployed site; do not use a wildcard.

3. Deploy both public Edge Functions. `supabase/config.toml` disables gateway JWT verification for these endpoints; each function validates its origin and applies server-side rate limits:

   ```powershell
   supabase functions deploy jobs-feed
   supabase functions deploy contact
   ```

4. To forward **Urgent Support** messages, verify a sender domain with Resend and set the following Edge Function secrets. Use your real team inbox and a sender address Resend has verified:

   ```powershell
   supabase secrets set "RESEND_API_KEY=YOUR_RESEND_KEY" "ACCENTIA_CONTACT_TO=YOUR_TEAM_INBOX" "ACCENTIA_CONTACT_FROM=Accentia <accentia@your-verified-domain.example>"
   ```

   Never place these values in `app.js`, `supabase-config.js`, or a committed file. If these email secrets are absent, contact messages are still stored, but urgent messages are **not forwarded**; the form tells the sender.

Check **Edge Functions → Logs** and the `contact_inquiries` table in Supabase when testing. The contact form has no local-storage success fallback: it reports an error if the endpoint cannot store the message.

## Database checks and operational safety

The repository includes pgTAP checks for private-table permissions, moderator-only RPC access, audit logging, and submission rate-limit triggers:

```powershell
supabase test db supabase/tests/database/security.test.sql
```

`supabase test db` needs the local Supabase stack and Docker. Do not point database tests at production unless they are read-only and have been reviewed.

The live job-feed smoke check calls the deployed Edge Function and validates real listing fields and unique IDs:

```powershell
$projectUrl = 'https://YOUR-PROJECT.supabase.co'
$siteOrigin = 'https://your-domain.example'
.\supabase\tests\jobs-feed-smoke.ps1 -ProjectUrl $projectUrl -Origin $siteOrigin
```

For schema changes, add a dated SQL migration and review it before applying:

```powershell
supabase migration list
supabase db push
```

Keep the full `supabase/schema.sql` as the fresh-project reference; use migrations for updates to an existing project. Before applying production migrations, confirm there is a current database backup and review the project's backup/restore options in Supabase. Check **Logs → Postgres** and **Edge Functions → Logs** after changes; a hosted error-monitoring provider has not been selected or configured.

## What is included

- Supabase Auth sessions replace Accentia's simulated sign-in when the backend is configured.
- The database creates one profile for each new Auth user. Users can update their display name, but cannot grant themselves moderator access.
- Approved jobs and discussions are publicly readable; submitting, replying, liking, saving roles, tracking applications, and reporting require sign-in.
- Employer job posts can use the expanded cross-industry categories; saved roles retain their category for filtering and matching preferences.
- RemoteOK and Jobicy feeds are fetched server-side and cached; the browser consumes the Supabase `jobs-feed` Edge Function. Jobicy is credited and applications link to the original listing.
- Job posts, content reports, forum posts/replies, job-feed reads, and contact messages have server-side rate limits.
- Contact inquiries are stored privately; urgent email forwarding is optional and requires Resend secrets and a verified sender.
- Saved roles, applications, tasks, and notes are shared across the signed-in user's devices and private to that account.
- The site shows a cookie and browser-storage notice for essential sign-in and preference storage; no analytics or advertising cookies are currently used. Visitors can reopen the notice from the footer.
- Supabase Vault uploads are private to the owning account; demo-mode uploads remain browser-only file metadata.
- Notification preferences and a server-only event queue are available; actual email delivery remains disabled until a provider and server-side dispatcher are configured.
- Row Level Security and restricted column grants prevent users from approving their own listings or discussions.
- The `moderate_accentia_content` and `moderate_accentia_external_job` database functions enforce moderator-only job approval, closure, and external-feed hiding; `resolve_accentia_report` remains available for report moderation.
- Moderator job, forum, reply, and report decisions are stored in the moderator-only `moderation_audit_log` with actor, status change, reason, and timestamp.
- A moderator-only in-site queue covers pending jobs, forum posts/replies, and open user reports; every moderation decision records an audit event.

## Before launch

- Deploy the website on HTTPS and add the final domain to the Supabase redirect allow-list.
- Configure a production email provider in Supabase Auth so sign-up confirmations and password recovery emails are reliable.
- Select and configure a transactional email provider plus a server-side notification dispatcher and scheduler before enabling notification emails.
- Review Supabase Auth rate limits before opening public registration. CAPTCHA remains disabled until a provider is selected and its keys are configured in Supabase Auth.
- Assign moderators manually from the Supabase SQL Editor; never expose service credentials in the client.
- Verify the exact deployed website origin is included in `ACCENTIA_ALLOWED_ORIGINS` and the Supabase Auth redirect allow-list.
- Configure and periodically verify database backups, restore procedures, and monitoring/alerts for the live project.
- Treat job payment as a separate task: this setup does not verify payments or automatically approve paid listings.
- Existing local browser data is not automatically migrated into Supabase. Export or re-enter any data you want to keep.
