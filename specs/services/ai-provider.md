# Stabileo AI: what may be spent at OpenRouter

## Description

Stabileo AI runs on one OpenRouter key per environment, and OpenRouter stops answering when that
key's limit, a workspace's or guardrail's budget, or the account's shared balance runs out. A user
who still has Stabileo AI balance must not be the one who finds out. This service measures what is
left, says how long it lasts, and tells somebody in time. It lives in `apps/stabileo_ai`
(`StabileoAi.Monitor` and `StabileoAi.Limits`), beside the proxy it watches (`ai.md`).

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
- Thirteen kinds of alert, sent to an ntfy topic as well as the admin, each said once, again when it
  gets worse, and once more when it is over; critical ones nobody marks as seen are escalated
- A ping to an outside service after each good sampling, which calls somebody if Stabileo itself
  stops measuring
- Production's admin shows staging's totals beside its own, over a channel that can only read
- A checklist of what has to be true for a shortage to be seen and mended in time
- Changing the key's limit from the admin, by the few people the server names (*Changing the limit*)
- Raising production's limit before it runs out, within what one of them authorised. Off until then

**It never blocks anybody.** Nothing here is in the path of a request, save one that OpenRouter has
already refused over the key's limit, which an authorised raise may rescue. A monitor that is broken,
or knows nothing, changes no answer (`ai.md` says what a request does when OpenRouter refuses it).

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

## Changing the limit

Off until the server has a maximum (`AI_LIMIT_MAX_USD`), the people who may (`AI_LIMIT_ADMINS`) and a
way to do it. Until then the page says it is read only, and why.

**With what.** Only `StabileoAi.Limits.Target` touches the credential, and it can read one key and
set its `limit`. The address is the server's configuration, never the browser's. One of:

- `OPENROUTER_LIMITS_KEY` with `OPENROUTER_KEY_HASH`: an OpenRouter management key with only *API
  keys: Read & Write*. OpenRouter scopes that to a workspace, not to a key, so whoever holds it can
  create and delete keys there. The workspace must hold nothing but this environment's key
- `AI_LIMITS_GATEWAY_URL` with `AI_LIMITS_GATEWAY_TOKEN`: a go-between of ours, preferred when both are
  set. It answers `GET` with OpenRouter's `{"data": {"label", "limit", "limit_remaining",
  "limit_reset", …}}` and `PATCH {"limit": dollars}` with a status as OpenRouter's, for one key, under
  a maximum of its own

Each environment changes its own key and no other. Production shows staging's limit and has no way to
change it; staging has nothing of production's.

**A change**, in order:

1. The person is on the list and signed in within the last 15 minutes. Refreshing a session keeps
   `sessions.authenticated_at`, so staying signed in does not count
2. The amount is in US dollars, whole cents, over zero, not over the maximum, and for this environment
3. A row in `ai_limit_changes` claims the environment. A second change is told one is still open
4. The key is read. It must be the one requests run on (same label), its limit must still be the one
   the person was shown, and lowering it must leave at least the reserve
5. `PATCH` is sent once, with `limit` and nothing else. **It is never sent again**, not even by the HTTP client
   (`StabileoAi.HttpOnce`)
6. The key is read until it says what the limit is: `confirmed`; `superseded` by another amount;
   `failed` when three minutes later it still is the old one, or when nothing could be read in an hour.
   Until then it is `uncertain`, and the monitor reads it again every minute

An answer that never arrives is therefore neither a success nor a failure. The page says it is not
confirmed, and no other change can start.

**The automatic raise** is production's only, and needs `AI_LIMIT_AUTO_RAISE=on` besides. A person on
the list authorises: raise when less than this is left, by this much, up to this much per period, until
this date (90 days at most). It is looked at after each sampling, and when OpenRouter refuses a request
over the key's limit. The key is read again before anything is sent. It stops, and an alert says so, at
the first of: the server no longer allows it; the authorisation ended; the limit cannot be read; the key
changed; somebody changed the limit at OpenRouter; the limit does not renew; another budget cuts first;
the last raise failed within the hour; the balance is unknown or does not cover what is left plus the
raise; under half a day of history; spending has spiked; the period's cap; the authorised maximum.

It adds no credit and touches no other budget. **What it raised stays when the period renews**, because
OpenRouter renews the use and not the limit; the page and the message say so. Whoever wants it lower
lowers it.

## Data Model

| Table | Columns that matter | Ownership |
|-------|---------------------|-----------|
| `ai_limit_changes` | `environment`, `origin` (`admin`, `automatic`), `admin_id`, `status` (`pending`, `uncertain`, `confirmed`, `refused`, `failed`, `superseded`), `failure`, `previous_micros`, `requested_micros`, `found_micros`, `reset`, `period_on`, `requested_at`, `sent_at`, `settled_at` | Kept. `admin_id` is emptied with the account |
| `sessions` | `authenticated_at`: when the person last proved who they are | `accounts.md` |
| `ai_provider_monitors` | `environment` (unique), `next_sample_at`, `last_attempt_at`, `last_ok_at`, `failures`, `failure`, `balance_failure`, `fingerprint`, `rotated_at`, `snapshot` (another environment's card) | One row per environment watched from here |
| `ai_provider_readings` | `environment`, `taken_at`, what was spent per window, both limits, `account_spent_micros`, `balance_micros`, `fingerprint` | Pruned after 120 days |
| `ai_provider_alerts` | `environment`, `kind`, `level`, `severity`, `details`, `opened_at`, `resolved_at`, `acknowledged_at`, `acknowledged_by_id`, `delivery`, `notified_at`, `escalated_at` | Kept |

`fingerprint` is 64 bits of the key's SHA-256: it tells two keys apart and says nothing of either.
No table holds a key, its label or its hash.

Settings are in `system_settings`: `ai_provider_monitor` (thresholds, and what a person confirmed
about the account), `ai_provider_channel` (when the channel was tested) and `ai_limit_raise` (the terms
authorised, and the limit and key they were authorised for).

## Endpoints

Under `/api/v1/admin/ai`, for admins:

| Method | Path | Success | Errors |
|--------|------|---------|--------|
| `GET` | `/provider` | `200 {data}`: everything the page shows | 401 |
| `POST` | `/provider/refresh` | `200 {data}`. Reads at most once every 20 s, and never while OpenRouter asks to wait | 401, 429 |
| `PUT` | `/provider/settings` | `200 {data}`. Audited as `ai.monitor` | 401, 422 |
| `POST` | `/provider/alerts/:id/acknowledge` | `200 {data}` | 401, 404 |
| `POST` | `/provider/channel/test` | `200 {data}`. Sends a message that says it is a test | 401, 409 `ai_channel_not_configured`, 502 `ai_channel_failed`, 429 |
| `POST` | `/provider/limit` | `200 {data, change: {status: "confirmed"}}`, or `202` with `uncertain`. Audited as `ai.limit` when asked and `ai.limit_settled` when known | 401; 403 `ai_limit_not_allowed`, `reauthenticate`; 409 `ai_limits_not_configured`, `ai_limit_busy`, `ai_limit_changed`, `ai_limit_wrong_key`; 422 by field, or `ai_limit_too_low`; 429; 502 `ai_limit_unread` (nothing was sent), `ai_limit_not_made` |
| `PUT` | `/provider/limit/raise` | `200 {data}`. Audited as `ai.limit_raise` | 401, 403, 422, 429; 409 `ai_raise_blocked` with `details.reason` |
| `DELETE` | `/provider/limit/raise` | `200 {data}`. Takes the permission and not a fresh sign-in | 401, 403 |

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
| `raise` | An authorised automatic raise would not act | warning; critical once it is needed |

Every change of the limit that was sent is told on the topic too, with what became of it.

A kind that cannot be judged for want of data is neither raised nor cleared. One clears after its
condition has been gone for nine minutes, and a warning that comes back within six hours is recorded
without another message.

An alert is written before it is sent. Sending is an Oban job with five attempts; when they run out
the alert says it could not be sent, the escalation topic is tried, and the ping to the outside
service is withheld so that one calls somebody. Messages carry figures and the environment's name,
and nothing about any user, any request or the key.

## Permissions

Any admin may read, mark as seen and change thresholds, as with the rest of the AI pages. Changing the
limit, and authorising or turning off the automatic raise, is for the emails in `AI_LIMIT_ADMINS`: the
server's configuration and not the admin's, so no admin can add themselves.

Google does not let a site force the password to be typed again. Signing in again proves that somebody
at that browser holds the Google session, no more.

## Concurrency Invariants and Idempotency

| Table | Invariant | How |
|-------|-----------|-----|
| `ai_provider_monitors` | One per environment | Unique index, insert with `on_conflict: :nothing` |
| `ai_provider_monitors` | One reading per interval, however many instances run | `UPDATE … WHERE next_sample_at <= now` claims it |
| `ai_provider_readings` | One per environment and time | Unique index |
| `ai_provider_alerts` | One open alert per environment and kind | Partial unique index, and the monitor's row locked while alerts are reconciled |
| `ai_limit_changes` | One open change per environment, whoever starts it, on however many instances | Partial unique index on `pending` and `uncertain` |
| `ai_limit_changes` | Settled once | The row is locked and settled only while open |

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
| OpenRouter `GET` and `PATCH /keys/{hash}`, or our go-between | Changing the limit. Optional |
| OpenRouter `GET /credits` with `OPENROUTER_BILLING_KEY` | The shared balance. Optional: a management key with Billing read only |
| ntfy | Where alerts go. `AI_ALERT_NTFY_TOPIC`, `AI_ALERT_NTFY_ESCALATION_TOPIC`, `AI_ALERT_NTFY_SERVER`, `AI_ALERT_NTFY_TOKEN` |
| An outside heartbeat service | `AI_MONITOR_HEARTBEAT_URL`. The only thing that notices when the whole app is down |
| Staging's metrics | `AI_METRICS_TOKEN` on staging; `AI_PEER_METRICS_URL` and `AI_PEER_METRICS_TOKEN` on production |

`docs/DEPLOY.md` has the values. A key belongs to its own environment: none is ever copied to
another, used as a stand-in for another, or shared with the pull request reviews.

## Demo Data

None.

## Test Scenarios

`test/support/provider_world.ex` is a simulated OpenRouter, ntfy, heartbeat and staging, and
`test/support/open_router_sim.ex` one whose limit can be changed, spent and changed by hand. No test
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
| The limit is changed and OpenRouter's answer is lost | One `PATCH`; confirmed by reading, or `uncertain` until it is known |
| Two people change it at once, or somebody changed it at OpenRouter | One change; the other is told, and nothing of theirs is sent |
| A request runs into the limit with a raise authorised | One raise, one answer, one charge; six at once raise it once. The key is read again right away, and until then the raise is not taken for a change made by hand |
| Something is not as authorised | No raise, and an alert that says what stopped it |

The page itself is tested in a browser, at desktop and phone size, against the built admin site with a
simulated API: `web/e2e-admin`, `make test.web.admin`.
