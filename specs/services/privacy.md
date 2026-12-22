# Privacy requests

## Description

One circuit for the requests people make about their data and their contract: erasure of an account and its data, a copy of the data (access), objection, cancelling the service and withdrawing from the contract. Lives in `stabileo_privacy`; schemas in `stabileo_repo`. The profile, the admin site, the public cancellation form and the operator procedure for requests that arrive by mail (`docs/privacy/requests-procedure.md`) all go through `StabileoPrivacy.Requests` and `StabileoPrivacy.Erasure`, so they share the same rules, states and receipts.

A request is a record of what was asked, when, through which channel and what was done. It is never the deletion itself: a received, verified or restricted request, or a disabled account, is never reported as a completed erasure. Each stage is explicit and can be resumed:

| Stage | What happens | Who |
|-------|--------------|-----|
| Reception | The request is stored with its original date (`received_at`, the first mail even if it reached spam), its channel and an opaque `reference`. The requester gets the reference at once, and nothing says whether an account exists | Anyone (form), the account (profile), an admin (mail) |
| Verification | The identity of the requester is tied to the account: a fresh Google re-authentication with the same `sub` from the profile, or a documented method chosen by an admin (reply from the registered address, registered channel, other with a note). Identity documents are not requested by default | Account, admin |
| Restriction | Optional uses stop: the account is disabled, every session and refresh token is revoked, the optional consents are recorded as withdrawn, and pending advertising conversions for the account are cancelled. Reactivating a restricted account is refused | System |
| Impact | A dry run counts what each category holds, what blocks a direct deletion and which external tasks follow. It writes nothing and calls no one | Account (own), admin |
| Execution | One transaction: locks the account, its assignments and the per-account advisory locks used by saves and assignments; recomputes the impact under the locks; deletes or redacts every separable category; and either deletes the account row or leaves the part that needs review | System, after verification |
| Review | Data shared with other people (attempts of other students on the account's assignments, the account's own attempts in other people's assignments, feedback or forms that only share the email, an active admin access) is never deleted automatically. It waits with a due date for an admin decision: erase it, or pseudonymize the account and retain it with a written reason | Admin |
| External tasks | Durable rows per external system (advertising platforms, research copies, mailbox, backups, server logs, AI provider). No third party is called inside the transaction; each task is closed by hand with its evidence | Admin |
| Closure | The receipt keeps the reference, dates, the result per category and the reason of each exception. The contact address and free-text notes are purged after the identifier retention period | System, admin |

## Features

- **Erasure from the profile.** Profile → Privacy → "Delete my account and my data": consequences, the impact counts, a link to download projects first, cancel without changes, an explicit confirmation, and a fresh Google re-authentication that must return the session's own account and `sub`. The identity comes from the session; the client never names a target email or id. The re-authentication creates no account, opens no session, updates no profile and records no sign-in or advertising event, and works while `user_login_enabled` is off, since existing sessions keep working. Accepting new terms is not required: the endpoint does not look at the terms version. An account without a Google subject, a failed re-authentication or a person who can no longer sign in uses the mail channel (`contact@stabileo.com`), where an admin verifies and registers the request
- **Erasure by an admin.** The admin site separates "Disable", "Force logout" and "Manage erasure". An admin registers a mail request with its original date, sees the impact, documents the verification, restricts, and executes with a reinforced confirmation (typing the request's reference). An admin account, the acting admin's own account and an account with an active allowlist row are blockers: the allowlist row must be removed first, and inactive allowlist rows for the address are deleted with the account so a future sign-up cannot restore privileges
- **Never by similarity.** An account is selected by its UUID or by the exact stored email after trimming and lowercasing. Gmail dots, `+` aliases, names and partial matches never select an account. An address that only appears in a feedback row of another account, a feedback row without account, or a public research form is counted for review and never deleted by the address alone. An IP address is never used to select data
- **Third parties.** Assignments of the account with attempts by other accounts, and the account's attempts on other people's assignments, block the account row's deletion; the rest proceeds and the request goes to review. Resolving the review with `erase` deletes them; `pseudonymize` replaces the email (`erased-<reference>@erased.invalid`), clears name, Google subject, profile and addresses, keeps the account disabled, and leaves the assignments and attempts to their 365-day retention. Nothing is ever transferred to another teacher
- **Advertising jobs.** Conversion jobs are matched exactly per worker and field: Meta `events[].event_id`, `events[].user_data.external_id`, `events[].user_data.em`; TikTok `events[].event_id`, `events[].user.external_id`, `events[].user.email`; X `conversions[].conversion_id`, `conversions[].identifiers[].hashed_email`. Only jobs whose every event belongs to the account are touched. Waiting jobs (`available`, `scheduled`, `retryable`) are cancelled; their args and errors are replaced by a redaction marker, as are those of finished jobs. A job that is `executing` is left to finish and becomes an external task to verify, and a job that completed becomes a task to notify the platform: a send that already happened cannot be undone from here. A job carrying events of more than one account goes to review
- **Audit log.** Before identifiers are lost, rows of `admin_actions` targeting the account, its projects or its feedback are redacted: `target_id` becomes null and `details` become `{"redacted": "privacy", "request": <request id>}`. The action, the acting admin and the time stay, so the admins' own accountability is kept. Actions where the account was the acting admin are kept. The privacy circuit writes its own audit rows with the request as target and no personal data in `details`
- **Usage events.** They carry no account. The profile request may send the browser's own `install_id`, which the browser created and keeps; events with that id are deleted. Nothing else can attribute an event to a person, so no event is deleted by IP or session guess, and no reidentification table exists. The browser forgets its `install_id` afterwards
- **Restored backups.** After an erasure the SHA-256 of the account id is kept in `erased_accounts` until `privacy_backup_retention_days` (setting, 35 by default; it must be at least the real backup retention, pending infrastructure confirmation). `StabileoPrivacy.Release.reapply_erasures/0` deletes those accounts again after a restore, before the service reopens
- **Browser.** After an erasure the app clears the account state, the stored refresh token, the cloud project list cache, the pending activity queue and the usage `install_id` in this browser, and tells the other open tabs to do the same. It keeps the local autosave, models not saved to the cloud, third-party AI keys and refusals of optional uses. The receipt explains that other browsers keep their own local data until cleared from their settings
- **Service cancellation and withdrawal.** A public form, reachable without signing in from the "BOTÓN DE BAJA DE SERVICIO" and "BOTÓN DE ARREPENTIMIENTO" links (and their translations) shown on the first screen of the site and the app, records the kind, the original time, the email and an optional note, and answers at once with the reference and a receipt to keep. It never reveals whether an account exists, never deletes anything by itself, and does not ask to sign in, create an account, answer a survey or go through a retention offer. An admin verifies the requester reasonably (Disposición 3/2026) and resolves it. Cancelling the service, withdrawing from a contract and erasing data stay separate kinds: a cancellation or withdrawal is not an erasure, and a privacy request is not a waiver of any right
- **Inbox.** The admin site lists every request with kind, channel, status, assignee, due date and overdue alerts, and each request's tasks. There is no mail transport: an admin sends the receipt or the reply by hand and records when; preparing a draft never marks it sent
- **Access and copy.** A request of kind `access` is registered and tracked in the same inbox; the copy is prepared by an operator (`docs/privacy/requests-procedure.md`) and delivered through the verified channel. A self-service export is not part of this change
- **Identifier retention.** The contact address and free-text notes of a closed request are purged `privacy_identifier_retention_days` after closure (setting, 30 by default, pending legal review); the receipt keeps no email, IP, Google subject, account id or content. A daily job does the purge

## Data Model

| Table | Columns that matter | Ownership |
|-------|---------------------|-----------|
| `privacy_requests` | `reference` (unique, 12 characters without ambiguous symbols), `kind` (`erasure`, `access`, `objection`, `cancellation`, `withdrawal`), `channel` (`profile`, `email`, `admin`, `form`), `status` (`received`, `verified`, `restricted`, `needs_review`, `executed`, `closed`, `rejected`, `cancelled`), `received_at`, `due_at`, `account_id` (nullable, nilified when the account goes), `contact_email` (nullable, purged), `verification_method`, `verified_at`, `restricted_at`, `executed_at`, `closed_at`, `receipt_sent_at`, `review_reasons` (list), `review_due_at`, `results` (map: category → `{count, action}`), `notes` (purged), `assignee_id`, `identifiers_purged_at` | Created by the profile from the session's account, by the public form without account, or by an admin. `account_id` is set by the server, never taken from the requester |
| `privacy_request_tasks` | `request_id`, `system` (`meta`, `tiktok`, `x`, `google_ads`, `research_copies`, `mailbox`, `backups`, `server_logs`, `ai_provider`, `review`), `action` (`notify`, `verify`, `delete`, `decide`), `status` (`pending`, `done`, `not_applicable`, `failed`), `details` (counts and states, no identifiers), `due_at`, `completed_at`, `completed_by_id`, `note` (purged with the request) | Belongs to a request |
| `erased_accounts` | `account_hash` (SHA-256 hex of the account id, unique), `erased_at`, `expires_at` | Global, server only |

`accounts` rows are hard-deleted by an erasure, a deliberate exception to the soft-delete rule, as `assignments` already are. The foreign keys of `sessions`, `consents`, `projects`, `signup_sources`, `account_milestones`, `account_active_days`, `account_annotations`, `assignments` and `assignment_attempts` cascade; `feedback`, `admin_actions`, `institutions`, `admin_allowed_emails.added_by_id`, `account_annotations.updated_by_id` and `privacy_requests` nilify, and the erasure deletes or redacts what they would keep.

## Endpoints

Product: `/api/v1/privacy`, router `StabileoPrivacy.Router`.

| Method | Path | Auth | Rate limit | Success | Errors |
|--------|------|------|------------|---------|--------|
| `GET` | `/erasure/impact` | product token | 10/min per account | `200 {data: <impact>}` | 401 |
| `POST` | `/erasure` | product token | same bucket | `200 {data: <receipt>}`; body `{reauth_code, verifier, confirm: true, install_id?}`; an open erasure of the account answers its existing receipt | 401, 403 `reauth_required` (code missing, expired, of another account or `sub`), 422 `validation_error` (`confirm`) |
| `POST` | `/requests` | none | 5/min per address | `201 {data: <public receipt>}`; body `{kind: cancellation \| withdrawal \| erasure \| access \| objection, email, name?, contract?, details?, locale?}` | 422 `validation_error`, 429 |

Google re-authentication: `GET /api/v1/auth/google?attempt=…&purpose=reauth` opens Google as sign-in does; the callback answers a one-time code of type `user_oauth_reauth` naming the account found by `sub` only, and `POST /api/v1/privacy/erasure` trades it with the verifier. No session is opened by the code.

Admin: `/api/v1/admin/privacy`, router `StabileoPrivacy.AdminRouter`, admin tokens.

| Method | Path | Success | Errors |
|--------|------|---------|--------|
| `GET` | `/requests` | `200 {data: [<request>], meta}`; `status`, `kind`, `overdue=true`, `limit`/`offset`, `sort_by` `received_at`/`due_at` | 401 |
| `POST` | `/requests` | `201 {data: <request>}`; `{kind, channel, received_at, due_at?, contact_email?, account_id?, account_email?, notes?}`; recorded | 401, 422 |
| `GET` | `/requests/:id` | `200 {data: <request> + tasks + match}`; `match` is `none`, `one` (with the account id and status) or `disabled` | 401, 404 |
| `PUT` | `/requests/:id` | `200 {data}`; `assignee_id`, `due_at`, `notes`, `receipt_sent_at`, `status` (`closed`, `rejected`, `cancelled` with `reason`); recorded | 401, 404, 409 `invalid_transition`, 422 |
| `GET` | `/requests/:id/impact` | `200 {data: <impact>}` | 401, 404, 409 `no_account` |
| `POST` | `/requests/:id/verify` | `200 {data}`; `{method, note}`; links `account_id` from `account_email` or `account_id` given at registration; recorded | 401, 404, 409, 422 |
| `POST` | `/requests/:id/restrict` | `200 {data}`; recorded | 401, 404, 409 `not_verified`, 422 `blocked` with `details.blockers` |
| `POST` | `/requests/:id/execute` | `200 {data}`; `{confirm_reference}` must equal the reference; recorded | 401, 404, 409, 422 |
| `POST` | `/requests/:id/review` | `200 {data}`; `{decision: erase \| pseudonymize, reason}`; recorded | 401, 404, 409 `not_in_review`, 422 |
| `PUT` | `/tasks/:id` | `200 {data}`; `{status, note}`; closes the request when every task is done or not applicable and the request is `executed` | 401, 404, 422 |

`<impact>`: `{account: {exists, active, admin, google}, categories: [{key, count, action}], blockers: [code], reviews: [code], external: [{system, action, count}], warnings: [code]}`. Categories and actions are listed in `docs/privacy/data-map.md`. `<receipt>`: `{reference, kind, status, received_at, executed_at, results, review_reasons, pending: [system]}`. `<public receipt>`: `{reference, kind, received_at}`.

## Permissions

Profile endpoints act on the session's account only. The admin endpoints need an admin token. An admin cannot restrict or execute an erasure of an admin account or of their own account. Reactivating (`POST /admin/users/:id/enable`) an account with an open erasure answers 409 `erasure_in_progress`.

## Concurrency Invariants and Idempotency

- `privacy_requests.reference`: uniqueness, unique index; a colliding reference is drawn again.
- One open erasure per account: partial unique index on `account_id` where `kind = 'erasure'` and `status` is open. A second profile request answers the open one; a concurrent insert loses on the index and reads it back. Pinned by a duplicate-insert test.
- Execution: locks the request row and the account row `FOR UPDATE`, takes `projects:<id>` and `assignments:<id>` advisory locks, locks the account's assignments `FOR UPDATE` (so no attempt can start on them), then recomputes the impact. A save, an attempt start or a sign-in that races it either commits before (and is counted) or fails after (the account is gone or disabled). Pinned by a race test on real connections.
- Execution of an already executed or closed request is a no-op answering the stored receipt.
- `privacy_request_tasks`: unique `(request_id, system, action)`; tasks are upserted.
- `erased_accounts.account_hash`: unique; reapplying is idempotent.

## Non-functional Requirements

- No external call inside a transaction; no external call at all from the erasure code.
- Emails and account ids are never written to the logs by these modules; the request id is.
- The diagnostic for operators (`scripts/privacy/erasure-diagnostic.sql`) is read-only, runs against the schema before this change, and outputs counts only.
- Settings: `privacy_identifier_retention_days` (1–3650, 30), `privacy_backup_retention_days` (1–3650, 35), `research_downloads_enabled` (false).

## Dependencies

| Dependency | Purpose |
|------------|---------|
| `stabileo_auth` | Authentication plug, sessions, consents, admin audit, re-authentication code |
| `stabileo_marketing` | Oban, the conversion workers' argument shapes |
| `StabileoUtils.Plugs.RateLimit` | Per-account and per-address limits |

## Demo Data

None.

## Test Scenarios

| Scenario | Expected Result |
|----------|-----------------|
| Owner erases from the profile with a valid re-authentication | Account and every owned row gone; feedback of the account gone; audit rows redacted; conversion jobs cancelled and scrubbed; receipt `executed`; `erased_accounts` row |
| Re-authentication of another account, another `sub`, expired, or missing | 403 `reauth_required`, nothing written |
| A second request while one is open; two at once | One request; the same reference answered |
| Owner of an assignment with another student's attempt | Separable data gone, account and assignments kept, status `needs_review` with `third_party_attempts`; the other student's attempt intact |
| Review `pseudonymize` / `erase` | Account pseudonymized and kept with its assignments / account and assignments gone |
| Feedback of a third party with the same contact email; a feedback row without account | Kept, counted under review |
| Jobs in every state, and a job with two accounts' events | Waiting ones cancelled and scrubbed; executing one untouched with a task; completed scrubbed with a notify task; the shared job untouched and under review |
| Error in the middle of execution | Nothing changed; the request stays `restricted`; retrying completes |
| Attempt start racing the execution | Either counted and blocking, or refused; never deleted silently |
| Sign-up after an erasure with the same Google account | A new account, no link to the old data |
| Restore of a backup holding an erased account, then `reapply_erasures` | The account is gone again |
| Admin registers a mail request for an unknown address | Request stored with `match: none`; no account revealed to the requester |
| Admin tries to erase an admin or themselves | 422 `blocked` with `admin_account` or `self` |
| Enable an account with an open erasure | 409 `erasure_in_progress` |
| Public cancellation form | 201 with a reference; no account looked up in the answer; 429 after the limit |
