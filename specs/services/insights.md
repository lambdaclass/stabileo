# Insights

## Description

What the team learns from the product: anonymous usage events, feedback sent by signed-in users, and the metrics the admin site shows. Usage events are never tied to an account and never carry model contents; the full list of what is sent is published at `/usage-data`.

Sharing is on by default and the Terms say so; sign-up has no choice for it. A notice tells the user, with "Got it" as its only answer. Until the user acknowledges it, the browser stores nothing: each event names only the visit (`install_id` is `v-<session id>`). After "Got it", or on sign-up, the browser keeps a random `install_id` so distinct browsers can be counted. The user turns sharing off in Settings or in the profile, which stops sending.

## Features

- Batch ingestion of usage events, validated event by event: a malformed event is dropped and counted, never stored
- A server-side switch, `usage_telemetry_enabled` (off by default): while off, batches are answered and nothing is stored, and the app stops asking for consent
- Feedback from signed-in users (bug, idea, question, other, glossary for a term suggested from the blog's regional glossary, and ai_tokens for a request for Stabileo AI balance), optionally with a link to the open model; the link must start with the app's own address (`app_frontend_url` + `/`), because the admin site renders it as a link
- Admin metrics over a window: `days` back (1–3650), `from`/`to` dates (Buenos Aires days, both included) or `period=all`. `segment` (`basic-2d`, `basic-3d`, `basic`, `pro`, `edu`) narrows the usage events: a basic event is 2D or 3D by the `dim3` the app sends with every event since December 2026, and plain `basic` before that; the modes panel always counts every segment. `institution` narrows what is counted from accounts (accounts, projects): usage events carry no account and cannot be narrowed by it. `institutions` lists the 20 with most accounts: accounts, new and active (a lasting session) in the window, and how many ever solved, saved and exported. Admin metrics over the window, `{visitors, usage, gate, accounts, projects, feedback}`. A visit is a distinct `COALESCE(session_id, install_id)`. `visitors`: visits, browsers (distinct `install_id` without the `v-` prefix), visits with a `solve`, solves, and visits and solving visits per day. `usage`: per value, the visits that used it (tools, diagrams, advanced, examples, exports, step methods, gate actions, mode, version, locale), except `solve_outcomes` and `solve_dims`, which count solves. `gate`: visits shown the account request and visits that passed it. `accounts`: total, new in the window, active in 1, 7 and 30 days (`last_active_at` in that span: a session handed out), current consents. `projects`: total, owners, by mode, the per-account limit. `feedback`: unread
- Feedback list filters by sender with `account_id`
- A request for AI balance (`ai_tokens`) comes from the Stabileo AI panel while buying is off. An account has at most one that is not `done`: sending another answers the open one, without a second row. The admin inbox grants the balance from the row itself (`POST /api/v1/admin/ai/accounts/:id/grants`, `specs/services/ai.md`) and then marks the request done
- Admin feedback inbox with status (`new`, `read`, `done`)
- `StabileoInsights.Retention` deletes events older than 395 days (13 months) once a day, as the privacy policy promises

## Data Model

| Table | Columns that matter | Ownership |
|-------|---------------------|-----------|
| `usage_events` | `install_id` and `session_id` (random ids made by the browser), `name` (`^[a-z][a-z0-9_.:-]{0,63}$`), `props` (≤ 20 scalar values, strings ≤ 120 chars), `app_version`, `app_mode`, `locale`, `occurred_at` (within 7 days back and 5 minutes ahead) | None: no account, no IP address |
| `feedback` | `kind`, `message` (≤ 4000), `contact_email`, `page`, `app_version`, `user_agent`, `model_link`, `status` | `account_id` from the session; set to null if the account is deleted |

## Endpoints

Product: `/api/v1/insights`.

| Method | Path | Permission | Success | Errors |
|--------|------|------------|---------|--------|
| `POST` | `/events` | anyone | `202 {accepted, rejected, enabled}` | 422 (empty or > 100 events, no `install_id`), 429 `rate_limited` (more than 30 batches a minute from one address) |
| `POST` | `/feedback` | signed in | `201 {data: {id, status}}` | 401, 422 (`model_link` not on Stabileo, …) |

Admin: `/api/v1/admin/insights`, admin tokens only.

| Method | Path | Permission | Success | Errors |
|--------|------|------------|---------|--------|
| `GET` | `/summary` | admin | `200 {data}`: `days`, `since` (null for all time), `until`, `segment`, `institution`, `visitors`, `usage`, `gate`, `tutorials` (per walkthrough: visits that started and finished it, and the three cards it is most left on, from `tutorial.start`, `tutorial.done` and `tutorial.leave`'s `at` = `<id>:<card>`), `accounts` (adds `active_period`), `projects`, `institutions`, `feedback` | 401, 422 (`period`: a window out of range; `institution`: not an id) |
| `GET` | `/feedback` | admin | `200 {data, meta}` | 401 |
| `PUT` | `/feedback/:id` | admin | `200 {data}`; recorded in the audit log | 401, 404, 422 |

- Feedback list params: `limit`/`offset`, `sort_by` (`inserted_at` default desc, `status`, `kind`), filters `status`, `kind`, `search` (message, contact email)

## Permissions

Usage ingestion is open, as it must be for anonymous browsers. Feedback needs a product session, so the open endpoint cannot fill the inbox.

## Concurrency Invariants and Idempotency

- `usage_events`: none; append-only, and a duplicated batch only duplicates counts
- `feedback`: the status is a last-write-wins field set by admins. One open `ai_tokens` request per account: partial unique index `feedback_one_open_ai_tokens_index` on `account_id` where `kind = 'ai_tokens' AND status <> 'done'`; a concurrent second request answers the one that won, and reopening a request while another is open is a 422 on `account_id`

## Non-functional Requirements

- `/events` is rate limited per client address (`StabileoUtils.Plugs.RateLimit`, 30 batches a minute, in memory per node); the batch size cap and the per-event validation bound what one request can store
- Events are inserted with one `insert_all` per batch

## Dependencies

| Dependency | Purpose |
|------------|---------|
| `stabileo_auth` | Authentication plugs, the audit log, consent totals |
| `StabileoRepo.Features` | `usage_telemetry_enabled` |

## Demo Data

None.

## Test Scenarios

| Scenario | Expected Result |
|----------|-----------------|
| Switch off | `202 {enabled: false}`, nothing stored |
| Mixed batch | Valid events stored with the batch's shared fields; nested props, bad names, long strings, old timestamps dropped and counted |
| Feedback without a session | 401, nothing stored |
| Feedback with a `javascript:` or foreign `model_link` | 422 on `model_link`, nothing stored |
| A 31st batch in a minute from one address | 429 `rate_limited` with `retry-after`, nothing stored |
| Events older than 13 months | Deleted by the daily retention |
| Feedback status change | Updated, and an `feedback.status` audit row |
| Second request for AI balance while one is open | 201 with the open request; one row |
| Request for AI balance after the last one is done | A new row |
| Reopening a done request while another is open | 422 on `account_id`, status unchanged |
| Summary | Counts match the rows: browsers are distinct stable `install_id`, visits are distinct sessions, breakdowns count visits and solve breakdowns count solves, consents are each account's latest decision |
