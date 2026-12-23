-- Read-only impact of an erasure request, in counts. Runs against the schema before and after the
-- privacy-requests change: it reads only tables that existed before it.
--
--   psql "$DATABASE_URL" -X -v account_id=<uuid> -f scripts/privacy/erasure-diagnostic.sql
--   psql "$DATABASE_URL" -X -v email=<address as registered> -f scripts/privacy/erasure-diagnostic.sql
--
-- The address is matched exactly after trimming and lowercasing, never by similarity. Prefer the
-- account id when statements may be logged. See docs/privacy/requests-procedure.md.

\set ON_ERROR_STOP on
\if :{?account_id}
\else
\set account_id ''
\endif
\if :{?email}
\else
\set email ''
\endif

BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '60s';

WITH params AS (
  SELECT NULLIF(btrim(:'account_id'), '') AS account_id,
         NULLIF(lower(btrim(:'email')), '') AS email
),
target AS (
  SELECT a.id, a.email, a.is_active, a.google_subject IS NOT NULL AS google
  FROM accounts a, params p
  WHERE (p.account_id IS NOT NULL AND a.id::text = p.account_id)
     OR (p.email IS NOT NULL AND a.email = p.email)
),
one AS (
  SELECT * FROM target WHERE (SELECT count(*) FROM target) = 1
),
lookup AS (
  SELECT COALESCE(p.email, (SELECT lower(btrim(email)) FROM one)) AS email FROM params p
),
hashes AS (
  SELECT encode(sha256(convert_to(o.id::text, 'UTF8')), 'hex') AS id_hash,
         encode(sha256(convert_to(lower(btrim(o.email)), 'UTF8')), 'hex') AS email_hash
  FROM one o
),
owned_assignments AS (
  SELECT s.id FROM assignments s JOIN one o ON s.account_id = o.id
),
shared_assignments AS (
  SELECT DISTINCT t.assignment_id AS id
  FROM assignment_attempts t JOIN one o ON t.account_id <> o.id
  WHERE t.assignment_id IN (SELECT id FROM owned_assignments)
),
own_projects AS (
  SELECT pr.id FROM projects pr JOIN one o ON pr.account_id = o.id
),
own_feedback AS (
  SELECT f.id FROM feedback f JOIN one o ON f.account_id = o.id
),
job_events AS (
  SELECT j.id, j.state, j.worker, e,
         CASE j.worker
           WHEN 'StabileoMarketing.Workers.MetaConversionSender' THEN 'meta'
           WHEN 'StabileoMarketing.Workers.TikTokConversionSender' THEN 'tiktok'
           ELSE 'x'
         END AS platform
  FROM oban_jobs j,
       jsonb_array_elements(CASE j.worker
                              WHEN 'StabileoMarketing.Workers.XConversionSender' THEN COALESCE(j.args -> 'conversions', '[]'::jsonb)
                              ELSE COALESCE(j.args -> 'events', '[]'::jsonb)
                            END) e
  WHERE j.worker IN ('StabileoMarketing.Workers.MetaConversionSender',
                     'StabileoMarketing.Workers.TikTokConversionSender',
                     'StabileoMarketing.Workers.XConversionSender')
),
-- The rules of StabileoMarketing.EventIdentity, the same as manual-erasure.sql: every account
-- identifier an event carries has to name this account. One that names it next to another, or in
-- an unknown form, or that only shares the email hash, is a conflict for review.
classified AS (
  SELECT ev.id, ev.state, ev.platform,
         CASE
           WHEN ev.accounts IS NOT NULL AND h.id_hash = ALL (ev.accounts) THEN 'own'
           WHEN strpos(ev.e::text, h.id_hash) > 0 OR strpos(ev.e::text, h.email_hash) > 0 THEN 'conflict'
           ELSE 'none'
         END AS kind
  FROM (
    SELECT j.*,
           (SELECT array_agg(regexp_replace(r, '^(first_save|activation|return)-', ''))
            FROM unnest(CASE WHEN j.platform = 'x' THEN ARRAY[j.e ->> 'conversion_id']
                        ELSE ARRAY[j.e ->> 'event_id', j.e -> CASE j.platform WHEN 'meta' THEN 'user_data' ELSE 'user' END ->> 'external_id'] END) r
            WHERE r <> '') AS accounts
    FROM job_events j
  ) ev, hashes h
),
jobs AS (
  SELECT id, state, platform,
         count(*) FILTER (WHERE kind = 'own') AS own,
         count(*) FILTER (WHERE kind = 'conflict') AS conflict,
         count(*) AS events
  FROM classified
  GROUP BY id, state, platform
),
rows (category, value) AS (
  SELECT 'accounts_matched', (SELECT count(*) FROM target)::text
  UNION ALL SELECT 'account_id', (SELECT id::text FROM one)
  UNION ALL SELECT 'account_active', (SELECT is_active::text FROM one)
  UNION ALL SELECT 'account_google', (SELECT google::text FROM one)
  UNION ALL SELECT 'blocker_admin_allowlist_active',
    (SELECT count(*) FROM admin_allowed_emails e, one o WHERE e.email = o.email AND e.is_active)::text
  UNION ALL SELECT 'allowlist_inactive',
    (SELECT count(*) FROM admin_allowed_emails e, one o WHERE e.email = o.email AND NOT e.is_active)::text
  UNION ALL SELECT 'sessions', (SELECT count(*) FROM sessions s JOIN one o ON s.account_id = o.id)::text
  UNION ALL SELECT 'consents', (SELECT count(*) FROM consents c JOIN one o ON c.account_id = o.id)::text
  UNION ALL SELECT 'projects_active', (SELECT count(*) FROM projects pr JOIN one o ON pr.account_id = o.id WHERE pr.is_active)::text
  UNION ALL SELECT 'projects_inactive', (SELECT count(*) FROM projects pr JOIN one o ON pr.account_id = o.id WHERE NOT pr.is_active)::text
  UNION ALL SELECT 'signup_source', (SELECT count(*) FROM signup_sources s JOIN one o ON s.account_id = o.id)::text
  UNION ALL SELECT 'milestones', (SELECT count(*) FROM account_milestones m JOIN one o ON m.account_id = o.id)::text
  UNION ALL SELECT 'active_days', (SELECT count(*) FROM account_active_days d JOIN one o ON d.account_id = o.id)::text
  UNION ALL SELECT 'annotation', (SELECT count(*) FROM account_annotations n JOIN one o ON n.account_id = o.id)::text
  UNION ALL SELECT 'ai_balance_entries', (SELECT count(*) FROM ai_ledger_entries e JOIN one o ON e.account_id = o.id)::text
  UNION ALL SELECT 'ai_requests', (SELECT count(*) FROM ai_requests r JOIN one o ON r.account_id = o.id)::text
  UNION ALL SELECT 'review_ai_purchases',
    (SELECT count(*) FROM ai_payments p JOIN one o ON p.account_id = o.id WHERE p.status NOT IN ('failed', 'expired'))::text
  UNION ALL SELECT 'feedback_own', (SELECT count(*) FROM own_feedback)::text
  UNION ALL SELECT 'review_feedback_same_email_other_sender',
    (SELECT count(*) FROM feedback f, lookup p
     WHERE p.email IS NOT NULL AND f.contact_email = p.email
       AND (f.account_id IS NULL OR f.account_id NOT IN (SELECT id FROM one)))::text
  UNION ALL SELECT 'review_research_forms_same_email',
    (SELECT count(*) FROM autoresearch_submissions s, lookup p
     WHERE p.email IS NOT NULL AND lower(s.contact_email) = p.email)::text
  UNION ALL SELECT 'assignments_owned', (SELECT count(*) FROM owned_assignments)::text
  UNION ALL SELECT 'review_assignments_with_other_students', (SELECT count(*) FROM shared_assignments)::text
  UNION ALL SELECT 'review_other_students_attempts',
    (SELECT count(*) FROM assignment_attempts t, one o
     WHERE t.assignment_id IN (SELECT id FROM shared_assignments) AND t.account_id <> o.id)::text
  UNION ALL SELECT 'review_own_attempts_in_other_assignments',
    (SELECT count(*) FROM assignment_attempts t JOIN assignments s ON s.id = t.assignment_id JOIN one o ON t.account_id = o.id
     WHERE s.account_id <> o.id)::text
  UNION ALL SELECT 'audit_rows_naming_account',
    (SELECT count(*) FROM admin_actions a, one o
     WHERE (a.target_type = 'account' AND a.target_id = o.id::text)
        OR (a.target_type = 'project' AND a.target_id IN (SELECT id::text FROM own_projects))
        OR (a.target_type = 'feedback' AND a.target_id IN (SELECT id::text FROM own_feedback)))::text
  UNION ALL SELECT 'external_research_downloads',
    (SELECT count(*) FROM admin_actions a
     WHERE a.action = 'project.research_download' AND a.target_type = 'project'
       AND a.target_id IN (SELECT id::text FROM own_projects))::text
  UNION ALL SELECT 'conversion_jobs_' || platform || '_' || state::text, count(*)::text
    FROM jobs WHERE conflict = 0 AND own = events GROUP BY platform, state
  UNION ALL SELECT 'conversion_jobs_mixed', (SELECT count(*) FROM jobs WHERE conflict = 0 AND own > 0 AND own < events)::text
  UNION ALL SELECT 'review_conversion_jobs_conflict', (SELECT count(*) FROM jobs WHERE conflict > 0)::text
)
SELECT category, COALESCE(value, '-') AS value FROM rows ORDER BY category;

ROLLBACK;
