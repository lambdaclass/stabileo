-- SUSPENDED. It erases only in the databases its automated tests create, and refuses `confirm` in
-- any other. Until the privacy release is deployed, an urgent request is contained and escalated
-- (docs/privacy/requests-procedure.md); after it, the admin site erases. It is kept for the import
-- of what it commits and for its rules, not as a way to erase real data.
--
-- Rehearsal, strictly read-only (one REPEATABLE READ, READ ONLY transaction, no hash printed):
--   psql "$DATABASE_URL" -X -v account_id=<uuid> -v label=<reference> \
--        -v received_at=<first message, ISO 8601 with offset> -f scripts/privacy/manual-erasure.sql
-- Erasure, in a test database: the same, plus -v confirm=<the same uuid>
--
-- It exits 0 only for a finished rehearsal or a committed erasure. Any refusal is an SQL error,
-- exit code 3, with nothing changed. The receipt is printed only after the COMMIT, read back from
-- the row the same transaction wrote in `admin_actions`: a rehearsal or a rollback leaves none.
-- If the connection drops after the COMMIT, the same command prints the same receipt again.
-- `rehearsal_sessions` is how many other sessions the automated tests keep open; never set it.

\set ON_ERROR_STOP on
\set AUTOCOMMIT on
\if :{?account_id}
\else
\set account_id ''
\endif
\if :{?label}
\else
\set label ''
\endif
\if :{?received_at}
\else
\set received_at ''
\endif
\if :{?confirm}
\else
\set confirm ''
\endif
\if :{?rehearsal_sessions}
\else
\set rehearsal_sessions 0
\endif

SET timezone = 'UTC';
SET lock_timeout = '10s';
SET statement_timeout = '60s';
SET idle_in_transaction_session_timeout = '120s';
SET client_min_messages = warning;

SELECT set_config('manual.account_id', btrim(:'account_id'), false) AS _a,
       set_config('manual.label', btrim(:'label'), false) AS _b,
       set_config('manual.received_at', btrim(:'received_at'), false) AS _c,
       set_config('manual.confirm', btrim(:'confirm'), false) AS _d,
       set_config('manual.sessions', :'rehearsal_sessions', false) AS _e,
       btrim(:'account_id') AS account_id, btrim(:'label') AS label, btrim(:'confirm') AS confirm \gset

DO $$
DECLARE
  received timestamptz;
BEGIN
  IF current_setting('manual.account_id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION 'REFUSED: account_id must be the account''s UUID, in lowercase';
  END IF;
  IF current_setting('manual.label') !~ '^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$' THEN
    RAISE EXCEPTION 'REFUSED: label must be the request reference, like ABCD-EFGH-JKMN';
  END IF;
  IF current_setting('manual.received_at') !~ '^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d)?(Z|[+-]\d\d:?\d\d)$' THEN
    RAISE EXCEPTION 'REFUSED: received_at must be the first message''s time, like 2026-12-01T10:30:00Z';
  END IF;
  received := current_setting('manual.received_at')::timestamptz;
  IF received > clock_timestamp() OR received < timestamptz '2025-01-01 00:00:00Z' THEN
    RAISE EXCEPTION 'REFUSED: received_at is not a possible reception time';
  END IF;
  IF current_setting('manual.confirm') NOT IN ('', current_setting('manual.account_id')) THEN
    RAISE EXCEPTION 'REFUSED: confirm does not match account_id';
  END IF;
  IF current_setting('manual.confirm') <> '' AND current_database() !~ '^privacy_manual_[0-9]+$' THEN
    RAISE EXCEPTION 'REFUSED: erasing by hand is suspended; contain and escalate (docs/privacy/requests-procedure.md)';
  END IF;
  IF to_regclass('privacy_requests') IS NOT NULL THEN
    RAISE EXCEPTION 'REFUSED: this database has the privacy release; use the admin site';
  END IF;
END $$;

SELECT :'confirm' <> '' AS executing \gset
SELECT encode(sha256(convert_to(btrim(:'account_id'), 'UTF8')), 'hex') AS id_hash \gset

SELECT EXISTS (SELECT 1 FROM admin_actions
               WHERE action = 'privacy.manual_erasure'
                 AND (details ->> 'reference' = btrim(:'label') OR details ->> 'account_hash' = :'id_hash')) AS already \gset

\if :already
DO $$
BEGIN
  IF (SELECT count(*) FROM admin_actions
      WHERE action = 'privacy.manual_erasure'
        AND (details ->> 'reference' = current_setting('manual.label')
             OR details ->> 'account_hash' = encode(sha256(convert_to(current_setting('manual.account_id'), 'UTF8')), 'hex'))) <> 1
     OR NOT EXISTS (
       SELECT 1 FROM admin_actions
       WHERE action = 'privacy.manual_erasure'
         AND details ->> 'reference' = current_setting('manual.label')
         AND details ->> 'account_hash' = encode(sha256(convert_to(current_setting('manual.account_id'), 'UTF8')), 'hex')
         AND (details ->> 'received_at')::timestamptz = current_setting('manual.received_at')::timestamptz) THEN
    RAISE EXCEPTION 'REFUSED: an erasure is already recorded with this reference or account and other data';
  END IF;
  IF EXISTS (SELECT 1 FROM accounts WHERE id = current_setting('manual.account_id')::uuid) THEN
    RAISE EXCEPTION 'REFUSED: an erasure is recorded for this account, and the account exists';
  END IF;
END $$;
\echo 'This erasure was already committed. Its receipt:'
SELECT 'manual-erasure-receipt: ' || details::text FROM admin_actions
WHERE action = 'privacy.manual_erasure' AND details ->> 'reference' = btrim(:'label') \g (format=unaligned tuples_only=on)
\quit
\endif

\if :executing
BEGIN TRANSACTION ISOLATION LEVEL READ COMMITTED;
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_stat_activity
      WHERE datname = current_database() AND pid <> pg_backend_pid() AND usename IS NOT NULL)
     > current_setting('manual.sessions')::int THEN
    RAISE EXCEPTION 'REFUSED: other clients are connected to this database; stop the backend and every other client first';
  END IF;
END $$;
-- Lock order: the account, its exams by id, then the whole job table. A student's start takes its
-- exam FOR SHARE before inserting, so it either commits before the count below or waits and fails.
SELECT count(*) AS _locked FROM (SELECT id FROM accounts WHERE id = :'account_id'::uuid FOR UPDATE) l \gset
SELECT count(*) AS _locked FROM (SELECT id FROM assignments WHERE account_id = :'account_id'::uuid ORDER BY id FOR UPDATE) l \gset
LOCK TABLE oban_jobs IN SHARE ROW EXCLUSIVE MODE;
\else
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY;
\endif

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM accounts WHERE id = current_setting('manual.account_id')::uuid) THEN
    RAISE EXCEPTION 'REFUSED: no account with that id';
  END IF;
END $$;

SELECT lower(btrim(email)) AS target_email,
       encode(sha256(convert_to(lower(btrim(email)), 'UTF8')), 'hex') AS email_hash
FROM accounts WHERE id = :'account_id'::uuid \gset

-- The rules of StabileoMarketing.EventIdentity: every account identifier an event carries has to
-- name this account. One that names it next to another, or in an unknown form, is a conflict.
WITH ad_jobs AS (
  SELECT id, state::text AS state, args, meta,
         CASE worker WHEN 'StabileoMarketing.Workers.MetaConversionSender' THEN 'meta'
                     WHEN 'StabileoMarketing.Workers.TikTokConversionSender' THEN 'tiktok'
                     WHEN 'StabileoMarketing.Workers.XConversionSender' THEN 'x' END AS platform
  FROM oban_jobs
  WHERE strpos(args::text, :'id_hash') > 0 OR strpos(args::text, :'email_hash') > 0
     OR strpos(args::text, :'account_id') > 0
),
events AS (
  SELECT j.id, j.state, j.platform, j.meta, x.ord, x.e, count(*) OVER (PARTITION BY j.id) AS in_job,
         (SELECT array_agg(regexp_replace(r, '^(first_save|activation|return)-', ''))
          FROM unnest(CASE WHEN j.platform = 'x' THEN ARRAY[x.e ->> 'conversion_id']
                      ELSE ARRAY[x.e ->> 'event_id', x.e -> CASE j.platform WHEN 'meta' THEN 'user_data' ELSE 'user' END ->> 'external_id'] END) r
          WHERE r <> '') AS accounts
  FROM ad_jobs j,
       jsonb_array_elements(CASE
         WHEN j.platform = 'x' AND jsonb_typeof(j.args -> 'conversions') = 'array' THEN j.args -> 'conversions'
         WHEN j.platform IN ('meta', 'tiktok') AND jsonb_typeof(j.args -> 'events') = 'array' THEN j.args -> 'events'
         ELSE '[]'::jsonb END) WITH ORDINALITY AS x(e, ord)
),
kinds AS (
  SELECT id, state, platform, ord, in_job,
         in_job = 1 AND meta ->> 'privacy_sent_as' IS DISTINCT FROM 'batch' AS alone,
         CASE WHEN accounts IS NOT NULL AND :'id_hash' = ALL (accounts) THEN 'own'
              WHEN strpos(e::text, :'id_hash') > 0 OR strpos(e::text, :'email_hash') > 0
                   OR strpos(e::text, :'account_id') > 0 THEN 'conflict'
              ELSE 'none' END AS kind
  FROM events
)
SELECT
  COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'state', state, 'platform', platform, 'ord', ord, 'alone', alone))
            FROM kinds WHERE kind = 'own'), '[]'::jsonb) AS own_events,
  (SELECT count(*) FROM kinds WHERE kind = 'conflict')
    + (SELECT count(*) FROM ad_jobs j WHERE NOT EXISTS (SELECT 1 FROM kinds k WHERE k.id = j.id AND k.kind <> 'none')) AS n_conflicts,
  (SELECT count(DISTINCT id) FROM kinds WHERE kind <> 'none'
     AND state NOT IN ('available', 'scheduled', 'retryable', 'completed', 'discarded', 'cancelled')) AS n_in_flight
\gset

SELECT
  (SELECT count(*) FROM accounts WHERE id = :'account_id'::uuid AND is_active) AS n_active,
  (SELECT count(*) FROM sessions WHERE account_id = :'account_id'::uuid AND revoked_at IS NULL AND expires_at > now()) AS n_sessions,
  (SELECT count(*) FROM admin_allowed_emails WHERE lower(email) = :'target_email' AND is_active) AS n_admin,
  (SELECT count(*) FROM assignment_attempts t JOIN assignments s ON s.id = t.assignment_id
   WHERE s.account_id = :'account_id'::uuid AND t.account_id <> :'account_id'::uuid) AS n_others_attempts,
  (SELECT count(*) FROM assignment_attempts t JOIN assignments s ON s.id = t.assignment_id
   WHERE t.account_id = :'account_id'::uuid AND s.account_id <> :'account_id'::uuid) AS n_attempts_elsewhere,
  (SELECT count(*) FROM feedback WHERE lower(btrim(contact_email)) = :'target_email'
     AND account_id IS DISTINCT FROM :'account_id'::uuid) AS n_feedback_same_email,
  (SELECT count(*) FROM autoresearch_submissions WHERE lower(btrim(contact_email)) = :'target_email') AS n_research_forms,
  (SELECT count(*) FROM ai_payments WHERE account_id = :'account_id'::uuid
     AND status NOT IN ('failed', 'expired')) AS n_purchases,
  (SELECT count(*) FROM projects WHERE account_id = :'account_id'::uuid) AS n_projects,
  (SELECT count(*) FROM feedback WHERE account_id = :'account_id'::uuid) AS n_feedback,
  (SELECT count(*) FROM assignments WHERE account_id = :'account_id'::uuid) AS n_assignments
\gset

SELECT (:n_active + :n_sessions + :n_admin + :n_others_attempts + :n_attempts_elsewhere + :n_feedback_same_email
        + :n_research_forms + :n_purchases + :n_conflicts + :n_in_flight) > 0 AS blocked,
       jsonb_array_length(:'own_events'::jsonb) AS n_own_events \gset

\echo 'To erase: 1 account,' :n_projects 'projects,' :n_feedback 'comments,' :n_assignments 'exams,' :n_own_events 'conversion events.'
\echo 'Blockers (all must be 0):'
\echo '  account still enabled:' :n_active
\echo '  sessions still open:' :n_sessions
\echo '  admin allowlist entry:' :n_admin
\echo '  other people''s attempts on its exams:' :n_others_attempts
\echo '  its attempts on someone else''s exams:' :n_attempts_elsewhere
\echo '  comments that only share the address:' :n_feedback_same_email
\echo '  research forms with the address:' :n_research_forms
\echo '  purchases of AI balance:' :n_purchases
\echo '  conversions of contradictory or unproven identity:' :n_conflicts
\echo '  conversions being sent:' :n_in_flight

\if :executing
\else
ROLLBACK;
\if :blocked
\echo 'REHEARSAL: nothing changed. The erasure would be refused.'
\else
\echo 'REHEARSAL: nothing changed. No blockers now; the erasure checks them again under lock.'
\endif
\quit
\endif

\if :blocked
DO $$ BEGIN RAISE EXCEPTION 'REFUSED: nothing changed; see the blockers above'; END $$;
\endif

SELECT set_config('manual.own_events', :'own_events', true) AS _f,
       set_config('manual.target_email', :'target_email', true) AS _g \gset

DO $$
DECLARE
  target uuid := current_setting('manual.account_id')::uuid;
  address text := current_setting('manual.target_email');
  own jsonb := current_setting('manual.own_events')::jsonb;
  waiting text[] := ARRAY['available', 'scheduled', 'retryable'];
  expected int;
  written int;
BEGIN
  SELECT count(DISTINCT e ->> 'id') INTO expected FROM jsonb_array_elements(own) e;

  WITH own_ords AS (
    SELECT (e ->> 'id')::bigint AS id, e ->> 'state' AS state, e ->> 'platform' AS platform,
           array_agg((e ->> 'ord')::bigint) AS ords
    FROM jsonb_array_elements(own) e GROUP BY 1, 2, 3
  ),
  kept AS (
    SELECT o.id, o.state, CASE o.platform WHEN 'x' THEN 'conversions' ELSE 'events' END AS key,
           (SELECT jsonb_agg(x.e ORDER BY x.ord)
            FROM jsonb_array_elements(j.args -> CASE o.platform WHEN 'x' THEN 'conversions' ELSE 'events' END)
                 WITH ORDINALITY AS x(e, ord)
            WHERE x.ord <> ALL (o.ords)) AS events
    FROM own_ords o JOIN oban_jobs j ON j.id = o.id
  )
  UPDATE oban_jobs j
  SET state = CASE WHEN k.events IS NULL AND j.state::text = ANY (waiting) THEN 'cancelled' ELSE j.state END,
      cancelled_at = CASE WHEN k.events IS NULL AND j.state::text = ANY (waiting) THEN now() ELSE j.cancelled_at END,
      args = CASE WHEN k.events IS NULL THEN '{"redacted": "privacy"}'::jsonb
                  ELSE jsonb_set(j.args, ARRAY[k.key], k.events) END,
      meta = CASE WHEN k.events IS NULL THEN '{}'::jsonb
                  WHEN j.state::text = 'completed' THEN j.meta || '{"privacy_sent_as": "batch"}'
                  WHEN cardinality(j.errors) > 0 THEN '{"privacy_sent_as": "attempt"}'::jsonb || j.meta
                  ELSE j.meta END,
      errors = ARRAY[]::jsonb[]
  FROM kept k
  WHERE j.id = k.id AND j.state::text = k.state;
  GET DIAGNOSTICS written = ROW_COUNT;
  IF written <> expected THEN
    RAISE EXCEPTION 'REFUSED: a conversion job changed while it was being erased; nothing changed';
  END IF;

  UPDATE admin_actions a
  SET target_id = NULL,
      details = jsonb_build_object('redacted', 'privacy', 'request', current_setting('manual.label'))
  WHERE (a.target_type = 'account' AND a.target_id = target::text)
     OR (a.target_type = 'project' AND a.target_id IN (SELECT id::text FROM projects WHERE account_id = target))
     OR (a.target_type = 'feedback' AND a.target_id IN (SELECT id::text FROM feedback WHERE account_id = target))
     OR (a.target_type = 'allowed_email'
         AND a.target_id IN (SELECT id::text FROM admin_allowed_emails WHERE lower(email) = address AND NOT is_active));

  DELETE FROM feedback WHERE account_id = target;
  DELETE FROM admin_allowed_emails WHERE lower(email) = address AND NOT is_active;
  DELETE FROM accounts WHERE id = target;
  GET DIAGNOSTICS written = ROW_COUNT;
  IF written <> 1 THEN
    RAISE EXCEPTION 'REFUSED: the account was not deleted; nothing changed';
  END IF;

  INSERT INTO admin_actions (id, action, target_type, details, inserted_at)
  SELECT gen_random_uuid(), 'privacy.manual_erasure', 'privacy_request',
         jsonb_build_object(
           'reference', current_setting('manual.label'),
           'account_hash', encode(sha256(convert_to(target::text, 'UTF8')), 'hex'),
           'received_at', to_char(current_setting('manual.received_at')::timestamptz AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
           'erased_at', to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
           'conversions', COALESCE((SELECT jsonb_agg(DISTINCT jsonb_build_object(
              'id', e -> 'id', 'platform', e -> 'platform', 'state', e -> 'state', 'alone', e -> 'alone'))
              FROM jsonb_array_elements(own) e), '[]'::jsonb)),
         now();
END $$;

COMMIT;

SELECT NOT EXISTS (SELECT 1 FROM accounts WHERE id = :'account_id'::uuid)
   AND EXISTS (SELECT 1 FROM admin_actions WHERE action = 'privacy.manual_erasure'
               AND details ->> 'reference' = :'label' AND details ->> 'account_hash' = :'id_hash') AS verified \gset
\if :verified
\echo 'COMMITTED.'
SELECT 'manual-erasure-receipt: ' || details::text FROM admin_actions
WHERE action = 'privacy.manual_erasure' AND details ->> 'reference' = :'label' \g (format=unaligned tuples_only=on)
\else
DO $$ BEGIN RAISE EXCEPTION 'UNCERTAIN: the erasure could not be read back; run the same command again before anything else'; END $$;
\endif
