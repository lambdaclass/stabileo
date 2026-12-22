-- Erases one account by hand, for an urgent request while the privacy release is not deployed.
-- Written for the schema production has before it (no privacy tables), and safe on the one after.
--
--   psql "$DATABASE_URL" -X -v account_id=<uuid> -v label=<request reference> -f scripts/privacy/manual-erasure.sql
--   psql "$DATABASE_URL" -X -v account_id=<uuid> -v label=<request reference> -v confirm=<the same uuid> -f ...
--
-- Without `confirm` equal to the account id it only reports and rolls back. It refuses, changing
-- nothing, whenever other people's data or a decision is involved: an admin allowlist entry,
-- other people's attempts on the account's exams, its own attempts on someone else's, comments or
-- research forms that only share the address, a conversion matched by the address alone, or a
-- conversion being sent right now. Those wait for the review in the admin, after the release.
--
-- Keep the printed `ledger_account_hash` with the request: after the release,
-- StabileoPrivacy.Release.import_manual_erasure/3 records it in the ledger, so a restored backup
-- is cleaned too. See docs/privacy/requests-procedure.md.

\set ON_ERROR_STOP on
\if :{?account_id}
\else
\echo 'Pass -v account_id=<uuid>.'
\quit
\endif
\if :{?label}
\else
\set label 'manual'
\endif
\if :{?confirm}
\else
\set confirm ''
\endif

BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '60s';

SELECT EXISTS (SELECT 1 FROM accounts WHERE id::text = btrim(:'account_id')) AS found \gset

\if :found
\else
\echo 'No account with that id. Nothing changed.'
ROLLBACK;
\quit
\endif

SELECT a.id AS target_id, lower(btrim(a.email)) AS target_email
FROM accounts a WHERE a.id::text = btrim(:'account_id') FOR UPDATE \gset

SELECT encode(sha256(convert_to(:'target_id', 'UTF8')), 'hex') AS id_hash,
       encode(sha256(convert_to(:'target_email', 'UTF8')), 'hex') AS email_hash \gset

CREATE TEMP TABLE erasure_events ON COMMIT DROP AS
SELECT j.id, j.state, j.worker, ord, e,
       CASE
         WHEN j.worker = 'StabileoMarketing.Workers.XConversionSender'
              AND e ->> 'conversion_id' IN (:'id_hash', 'first_save-' || :'id_hash') THEN 'own'
         WHEN j.worker <> 'StabileoMarketing.Workers.XConversionSender'
              AND (e ->> 'event_id' IN (:'id_hash', 'first_save-' || :'id_hash')
                   OR COALESCE(e -> 'user_data', e -> 'user') ->> 'external_id' = :'id_hash') THEN 'own'
         WHEN COALESCE(e -> 'user_data' ->> 'em', e -> 'user' ->> 'email') = :'email_hash' THEN 'conflict'
         WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(e -> 'identifiers', '[]'::jsonb)) i
                      WHERE i ->> 'hashed_email' = :'email_hash') THEN 'conflict'
         ELSE 'none'
       END AS kind
FROM oban_jobs j,
     jsonb_array_elements(CASE j.worker
                            WHEN 'StabileoMarketing.Workers.XConversionSender' THEN COALESCE(j.args -> 'conversions', '[]'::jsonb)
                            ELSE COALESCE(j.args -> 'events', '[]'::jsonb)
                          END) WITH ORDINALITY AS x(e, ord)
WHERE j.worker IN ('StabileoMarketing.Workers.MetaConversionSender',
                   'StabileoMarketing.Workers.TikTokConversionSender',
                   'StabileoMarketing.Workers.XConversionSender');

SELECT
  EXISTS (SELECT 1 FROM admin_allowed_emails WHERE lower(email) = :'target_email' AND is_active) AS blocked_admin,
  EXISTS (SELECT 1 FROM assignment_attempts t JOIN assignments s ON s.id = t.assignment_id
          WHERE s.account_id = :'target_id' AND t.account_id <> :'target_id') AS blocked_third_party_attempts,
  EXISTS (SELECT 1 FROM assignment_attempts t JOIN assignments s ON s.id = t.assignment_id
          WHERE t.account_id = :'target_id' AND s.account_id <> :'target_id') AS blocked_own_attempts_elsewhere,
  EXISTS (SELECT 1 FROM feedback f WHERE f.contact_email = :'target_email'
          AND (f.account_id IS NULL OR f.account_id <> :'target_id')) AS blocked_feedback_same_email,
  EXISTS (SELECT 1 FROM autoresearch_submissions s WHERE lower(s.contact_email) = :'target_email') AS blocked_research_form,
  EXISTS (SELECT 1 FROM erasure_events WHERE kind = 'conflict') AS blocked_conversion_conflict,
  EXISTS (SELECT 1 FROM erasure_events WHERE kind = 'own' AND state NOT IN
          ('available', 'scheduled', 'retryable', 'completed', 'discarded', 'cancelled')) AS blocked_send_in_flight
\gset

SELECT (:'blocked_admin' OR :'blocked_third_party_attempts' OR :'blocked_own_attempts_elsewhere'
        OR :'blocked_feedback_same_email' OR :'blocked_research_form'
        OR :'blocked_conversion_conflict' OR :'blocked_send_in_flight') AS blocked \gset

\if :blocked
\echo 'Refused, nothing changed. Blockers:'
\echo '  admin allowlist entry:' :blocked_admin
\echo '  other people''s attempts on its exams:' :blocked_third_party_attempts
\echo '  its attempts on someone else''s exams:' :blocked_own_attempts_elsewhere
\echo '  comments that only share the address:' :blocked_feedback_same_email
\echo '  research forms with the address:' :blocked_research_form
\echo '  conversion matched by the address alone:' :blocked_conversion_conflict
\echo '  conversion being sent now (retry in a minute):' :blocked_send_in_flight
ROLLBACK;
\quit
\endif

WITH own_jobs AS (
  SELECT id FROM erasure_events GROUP BY id HAVING bool_and(kind = 'own')
)
UPDATE oban_jobs j
SET state = CASE WHEN j.state IN ('available', 'scheduled', 'retryable') THEN 'cancelled' ELSE j.state END,
    cancelled_at = CASE WHEN j.state IN ('available', 'scheduled', 'retryable') THEN now() ELSE j.cancelled_at END,
    args = '{"redacted": "privacy"}'::jsonb,
    errors = ARRAY[]::jsonb[],
    meta = '{}'::jsonb
FROM own_jobs o
WHERE j.id = o.id
  AND j.state IN ('available', 'scheduled', 'retryable', 'completed', 'discarded', 'cancelled');

WITH mixed AS (
  SELECT id, worker,
         jsonb_agg(e ORDER BY ord) FILTER (WHERE kind <> 'own') AS kept
  FROM erasure_events
  GROUP BY id, worker
  HAVING bool_or(kind = 'own') AND NOT bool_and(kind = 'own')
)
UPDATE oban_jobs j
SET args = jsonb_set(j.args,
                     CASE WHEN m.worker = 'StabileoMarketing.Workers.XConversionSender' THEN '{conversions}'::text[] ELSE '{events}'::text[] END,
                     m.kept),
    errors = ARRAY[]::jsonb[]
FROM mixed m
WHERE j.id = m.id
  AND j.state IN ('available', 'scheduled', 'retryable', 'completed', 'discarded', 'cancelled');

UPDATE admin_actions a
SET target_id = NULL,
    details = jsonb_build_object('redacted', 'privacy', 'request', :'label')
WHERE (a.target_type = 'account' AND a.target_id = :'target_id')
   OR (a.target_type = 'project' AND a.target_id IN (SELECT id::text FROM projects WHERE account_id = :'target_id'))
   OR (a.target_type = 'feedback' AND a.target_id IN (SELECT id::text FROM feedback WHERE account_id = :'target_id'))
   OR (a.target_type = 'allowed_email'
       AND a.target_id IN (SELECT id::text FROM admin_allowed_emails WHERE lower(email) = :'target_email' AND NOT is_active));

DELETE FROM feedback WHERE account_id = :'target_id';
DELETE FROM admin_allowed_emails WHERE lower(email) = :'target_email' AND NOT is_active;
DELETE FROM accounts WHERE id = :'target_id';

\echo 'ledger_account_hash:' :id_hash

SELECT (btrim(:'confirm') = :'target_id') AS do_commit \gset
\if :do_commit
COMMIT;
\echo 'Committed.'
\else
ROLLBACK;
\echo 'Dry run: rolled back. Pass -v confirm=<the account id> to commit.'
\endif
