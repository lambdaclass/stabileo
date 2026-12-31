# Stabileo AI: what may be spent at OpenRouter

## Description

Stabileo AI runs on one OpenRouter key per environment, and OpenRouter stops answering when that
key's limit, a workspace's or guardrail's budget, or the account's shared balance runs out. A user
who still has Stabileo AI balance must not be the one who finds out. This service measures what is
left, says how long it lasts, and tells somebody in time. It lives in `apps/stabileo_ai`
(`StabileoAi.Monitor`), beside the proxy it watches (`ai.md`).

Four amounts are easy to confuse, and are never added up or shown as one another:

| Amount | Whose | Read from |
|--------|-------|-----------|
| The key's limit | One environment's key | `GET /api/v1/key` with that same key |
| The effective budget | The tightest of the key's limit, its guardrails and its workspace | `effective_budget` in the same answer |
| The account's balance | The OpenRouter account, shared by every key | `GET /api/v1/credits`, with a billing key |
| A user's balance | One user | Stabileo's own ledger (`ai.md`). Not part of this service |

## Features

- Reads the key every five minutes (1 to 15, from the admin) and keeps the readings for 120 days
- Says what is left, how long it lasts at the current pace, and whether that is before it renews
- A reserve: what the worst stretch of the last two weeks spent in the time somebody needs to step
  in, plus a margin, and never less than a minimum
- Twelve kinds of alert, sent to an ntfy topic as well as the admin, each said once, again when it
  gets worse, and once more when it is over; critical ones nobody marks as seen are escalated
- A ping to an outside service after each good sampling, which calls somebody if Stabileo itself
  stops measuring
- Production's admin shows staging's totals beside its own, over a channel that can only read
- A checklist of what has to be true for a shortage to be seen and mended in time

**It never blocks anybody.** Nothing here is in the path of a request. A monitor that is broken, or
knows nothing, changes no answer (`ai.md` says what a request does when OpenRouter refuses it).

## What the figures mean

- OpenRouter's windows are UTC days, weeks from Monday, and calendar months
- The amount at the top of a card is the effective budget's when OpenRouter reports one, and the
  key's otherwise. When they differ the card says so
- A limit of zero is used up. No limit is said as no limit, never as zero
- `state`: `ok`; `retrying` when the last reading failed; `stale` when the last good one is over 15
  minutes old; `waiting` before the first. An error is never shown as zero spending: the last good
  figures stay, with their age
- The pace is the higher of the last day's and the last week's, from the key's own running total.
  None is given with less than half a day of readings, and none is computed across a change of key
- What Stabileo recorded (`ai_requests.provider_cost_micros`) is compared with what OpenRouter
  counts, with what is still to come and what was never known said apart. They differ when the key
  changed this month, or when something else uses it

## Data Model

| Table | Columns that matter | Ownership |
|-------|---------------------|-----------|
| `ai_provider_monitors` | `environment` (unique), `next_sample_at`, `last_attempt_at`, `last_ok_at`, `failures`, `failure`, `balance_failure`, `fingerprint`, `rotated_at`, `snapshot` (another environment's card) | One row per environment watched from here |
| `ai_provider_readings` | `environment`, `taken_at`, what was spent per window, both limits, `account_spent_micros`, `balance_micros`, `fingerprint` | Pruned after 120 days |
| `ai_provider_alerts` | `environment`, `kind`, `level`, `severity`, `details`, `opened_at`, `resolved_at`, `acknowledged_at`, `acknowledged_by_id`, `delivery`, `notified_at`, `escalated_at` | Kept |

`fingerprint` is 64 bits of the key's SHA-256: it tells two keys apart and says nothing of either.
No table holds a key, its label or its hash.

Settings are in `system_settings`: `ai_provider_monitor` (thresholds, and what a person confirmed
about the account) and `ai_provider_channel` (when the channel was tested).

## Endpoints

Under `/api/v1/admin/ai`, for admins:

| Method | Path | Success | Errors |
|--------|------|---------|--------|
| `GET` | `/provider` | `200 {data}`: everything the page shows | 401 |
| `POST` | `/provider/refresh` | `200 {data}`. Reads at most once every 20 s, and never while OpenRouter asks to wait | 401, 429 |
| `PUT` | `/provider/settings` | `200 {data}`. Audited as `ai.monitor` | 401, 422 |
| `POST` | `/provider/alerts/:id/acknowledge` | `200 {data}` | 401, 404 |
| `POST` | `/provider/channel/test` | `200 {data}`. Sends a message that says it is a test | 401, 409 `ai_channel_not_configured`, 502 `ai_channel_failed`, 429 |

Under `/api/v1/ai`:

| Method | Path | Success | Errors |
|--------|------|---------|--------|
| `GET` | `/provider/metrics` | `200 {data}`: this environment's card | 401 without `AI_METRICS_TOKEN`; 404 where that is not set, is under 32 characters, or in production |

Production reads that from staging with a credential that is good for nothing else, to a fixed HTTPS
address, following no redirect. The answer is parsed field by field and what is not a known field of
the right type is dropped; no text from staging is shown.

## Alerts

| Kind | When | Severity |
|------|------|----------|
| `usage` | 70, 85, 95 % of the limit is used, or all of it | warning; critical from the last level |
| `reserve` | What is left is less than the reserve | critical |
| `projection` | At this pace it runs out before it renews | warning; critical within the time to step in |
| `balance` | The account's balance is under its reserve or gone, measured or as confirmed by a person | warning or critical |
| `recharge` | Automatic recharge is on and the balance has been under its threshold for 75 minutes | critical |
| `refused` | OpenRouter refused requests over our own account | critical, at once |
| `provider` | At least five requests failed at the provider lately, and half or more of all | warning |
| `credential` | OpenRouter does not take the key | critical |
| `stale` | No good reading in 15 minutes, or in an hour | warning, critical |
| `spike` | An hour's spending is over the threshold and several times the usual | warning |
| `expiry` | The key expires within 14 days, or 3 | warning, critical |
| `peer` | Staging has not answered in an hour | warning |

A kind that cannot be judged for want of data is neither raised nor cleared. One clears after its
condition has been gone for nine minutes, and a warning that comes back within six hours is recorded
without another message.

An alert is written before it is sent. Sending is an Oban job with five attempts; when they run out
the alert says it could not be sent, the escalation topic is tried, and the ping to the outside
service is withheld so that one calls somebody. Messages carry figures and the environment's name,
and nothing about any user, any request or the key.

## Permissions

Any admin may read, mark as seen and change thresholds, as with the rest of the AI pages.

## Concurrency Invariants and Idempotency

| Table | Invariant | How |
|-------|-----------|-----|
| `ai_provider_monitors` | One per environment | Unique index, insert with `on_conflict: :nothing` |
| `ai_provider_monitors` | One reading per interval, however many instances run | `UPDATE … WHERE next_sample_at <= now` claims it |
| `ai_provider_readings` | One per environment and time | Unique index |
| `ai_provider_alerts` | One open alert per environment and kind | Partial unique index, and the monitor's row locked while alerts are reconciled |

## Non-functional Requirements

- Every call out has a timeout of a few seconds, no redirects, and fixed addresses
- A failed reading backs off up to 15 minutes, and longer when `Retry-After` says so, up to an hour
- No raw answer from OpenRouter, ntfy or staging reaches a log, a table or a browser: only a category
- Turning it off is unsetting `OPENROUTER_API_KEY`, which turns Stabileo AI off with it. Without the
  other variables it still measures the key and shows alerts in the admin

## Dependencies

| Dependency | Purpose |
|------------|---------|
| OpenRouter `GET /key` | The key's own limit and spending |
| OpenRouter `GET /credits` with `OPENROUTER_BILLING_KEY` | The shared balance. Optional: a management key with Billing read only |
| ntfy | Where alerts go. `AI_ALERT_NTFY_TOPIC`, `AI_ALERT_NTFY_ESCALATION_TOPIC`, `AI_ALERT_NTFY_SERVER`, `AI_ALERT_NTFY_TOKEN` |
| An outside heartbeat service | `AI_MONITOR_HEARTBEAT_URL`. The only thing that notices when the whole app is down |
| Staging's metrics | `AI_METRICS_TOKEN` on staging; `AI_PEER_METRICS_URL` and `AI_PEER_METRICS_TOKEN` on production |

`docs/DEPLOY.md` has the values. A key belongs to its own environment: none is ever copied to
another, used as a stand-in for another, or shared with the pull request reviews.

## Demo Data

None.

## Test Scenarios

`test/support/provider_world.ex` is a simulated OpenRouter, ntfy, heartbeat and staging. No test
reaches a real one.

| Scenario | Expected Result |
|----------|-----------------|
| The limit crosses 85 % with nobody in the admin | One message on the topic, one open alert, and none again on the next reading |
| It gets worse, then renews | One message at 95 %, one that says it is over |
| The balance is gone and the key's limit is not | A critical `balance` alert; the limit's figures stay as they were |
| A workspace budget is lower than the key's limit | The card and the alerts follow the lower one, and it is named |
| OpenRouter fails, answers something incomplete, or asks to wait | The last figures with their age, no zero, a longer wait, no false alert |
| Two instances tick at once | One reading and one alert |
| The channel fails | Retried, then marked as not sent, escalated, and the outside ping withheld |
| Staging is down | Its last figures as old, and production's untouched |
| Production is asked for its metrics | 404 whatever the credential |
| No admin session | 401 on every route |

The page itself is tested in a browser, at desktop and phone size, against the built admin site with a
simulated API: `web/e2e-admin`, `make test.web.admin`.
