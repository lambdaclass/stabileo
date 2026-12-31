# Privacy requests

## Description

One circuit for the requests people make about their data and their contract: erasure of an account and its data, a copy of the data (access), objection, cancelling the service and withdrawing from the contract. Lives in `stabileo_privacy`; schemas in `stabileo_repo`. The profile, the admin site, the public cancellation form and the operator procedure for requests that arrive by mail (`docs/privacy/requests-procedure.md`) all go through `StabileoPrivacy.Requests` and `StabileoPrivacy.Erasure`, so they share the same rules, states and receipts.

A request is a record of what was asked, when, through which channel and what was done. It is never the deletion itself: a received, verified or restricted request, or a disabled account, is never reported as a completed erasure. Each stage is explicit and can be resumed:

| Stage | What happens | Who |
|-------|--------------|-----|
| Reception | The request is stored with its original date (`received_at`, the first mail even if it reached spam), its channel and an opaque `reference`. The requester gets the reference at once, and nothing says whether an account exists | Anyone (form), the account (profile), an admin (mail) |
| Verification | The identity of the requester is tied to the account: a fresh Google re-authentication with the same `sub` from the profile, or a documented method chosen by an admin (reply from the registered address, registered channel, other with a note). Identity documents are not requested by default | Account, admin |
| Restriction | Optional uses stop: the account is disabled and marked restricted, every session and refresh token is revoked, the optional consents are recorded as withdrawn, and pending advertising conversions for the account are cancelled. Reactivating a restricted account is refused. Students who already started one of its exams can finish them; nobody starts a new one | System |
| Impact | A dry run counts what each category holds, what blocks a direct deletion and which external tasks follow. It writes nothing and calls no one | Account (own), admin |
| Execution | One transaction: takes the request row, then the account row, then its advisory locks and assignment rows, in the order every writer of account data uses (`StabileoRepo.AccountLock`); recomputes the impact under the locks; deletes or redacts every separable category; and deletes the account row only when no review is pending | System, after verification |
| Review | Data shared with other people is never deleted automatically, and each reason is its own review with its own task: other students' attempts on the account's exams (only `pseudonymize`), the account's attempts on other exams, its purchases of AI balance (`erase`, or `keep` with the account pseudonymized), comments or forms that only share the address, conversions matched only by the address (`erase`/`keep` or `scrub`/`keep`). Each decision needs a typed basis and the reference; the account is deleted or pseudonymized when the last one is decided, and a reason that appeared meanwhile opens its own review instead | Admin |
| External tasks | One task per obligation: each advertising platform, Google, the AI provider, the mailbox, backups, server logs, research copies, conversions that were being sent. `verify` unless Stabileo knows a provider accepted the data (`notify`). Closed by hand with a kind of evidence and a note | Admin |
| Answer and closure | The acknowledgement and the final answer are recorded with when and through which channel; a request closes with a typed outcome only once the answer is recorded, and an erasure only with every task closed. Nothing is added after closure. Every typed text is purged after the identifier retention period | Admin, system |
| Ledger and register | Each step is a signed line written in its own transaction and then published to private storage outside the machine. An execution is announced and published before it erases: without an answer from the storage nothing is erased, the request stays restricted and ordered, and the node finishes it later. The node starts held until the register and the database agree (`docs/privacy/restore.md`) | System |

## Features

- **Erasure from the profile.** Profile → Privacy → "Delete my account and my data": consequences, the impact counts, a link to download projects first, cancel without changes, an explicit confirmation, and a fresh Google re-authentication that must return the session's own account and `sub`. The identity comes from the session; the client never names a target email or id. The re-authentication creates no account, opens no session, updates no profile and records no sign-in or advertising event, and works while `user_login_enabled` is off, since existing sessions keep working. Accepting new terms is not required: the endpoint does not look at the terms version. An account without a Google subject, a failed re-authentication or a person who can no longer sign in uses the mail channel (`contact@stabileo.com`), where an admin verifies and registers the request
- **Erasure by an admin.** The admin site separates "Disable", "Force logout" and "Manage erasure". An admin registers a mail request with its original date, sees the impact, documents the verification, restricts, and executes with a reinforced confirmation (typing the request's reference). An admin account, the acting admin's own account and an account with an active allowlist row are blockers: the allowlist row must be removed first, and inactive allowlist rows for the address are deleted with the account so a future sign-up cannot restore privileges
- **Never by similarity.** An account is selected by its UUID or by the exact stored email after trimming and lowercasing. Gmail dots, `+` aliases, names and partial matches never select an account. An address that only appears in a feedback row of another account, a feedback row without account, or a public research form is counted for review and never deleted by the address alone. An IP address is never used to select data
- **Third parties.** Exams of the account with attempts by other accounts are never deleted with it: the review allows only `pseudonymize`, and the trigger `accounts_keep_others_attempts` refuses deleting such an account whatever path tries. `pseudonymize` replaces the email (`erased-<reference>@erased.invalid`), clears name, Google subject, profile and addresses, keeps the account disabled, and leaves the exams and attempts to their 365-day retention. The account's own attempts on other exams are erased or kept by their own review. Nothing is ever transferred to another teacher
- **Advertising jobs.** An event is the account's when an identifier derived from its id names it: Meta and TikTok `event_id` or `external_id`, X `conversion_id`. An event that only shares the email hash, or shares it while naming another account, is a conflict for review: an address can belong to two accounts at different times. Waiting own jobs are cancelled and finished ones scrubbed, each write conditional on the state the job was read in; a job a worker took in between is reported in flight. Jobs that also carry other accounts lose only this account's events. Executing jobs are settled later (`accepted`, `not_sent`, `pruned`); an accepted send turns the platform's task into a notification. Every worker drops, right before sending, the events of an account that is restricted, disabled or gone
- **Audit log.** Before identifiers are lost, rows of `admin_actions` targeting the account, its projects or its feedback are redacted: `target_id` becomes null and `details` become `{"redacted": "privacy", "request": <request id>}`. The action, the acting admin and the time stay, so the admins' own accountability is kept. Actions where the account was the acting admin are kept. The privacy circuit writes its own audit rows with the request as target and no personal data in `details`
- **Usage events.** They carry a random browser id and no account; a browser can be shared and the id proves nobody's identity. The erasure sends no browser id and deletes no event; the browser forgets its id, so nothing links the events to anyone
- **Restored backups.** `StabileoPrivacy.Ledger` keeps in the database, signed and chained, the reference, the account id's hash, the stage, the outcome, the dates and the review decisions, element by element, of every erasure. `StabileoPrivacy.Register` keeps a copy in a private bucket whose entries cannot be replaced or deleted, with a head that carries a token this database issued: a token it does not know was written by a later state of it, so this is a restored copy, however recent. In production `StabileoPrivacy.Gate` holds the node (no jobs, nothing written outside; 503 `service_held` except health and the reception of public requests) until they agree. Without an answer from the storage only an ordinary restart opens, proved by the note `StabileoPrivacy.Continuity` leaves in the memory of the machine. `StabileoPrivacy.Release.reconcile_after_restore/0` replays the steps and `reopen_after_restore/1` lets the copy back once the operator says from when the cases kept outside were compared; an intent without an outcome erases nothing and comes back as a restriction to decide. `erased_accounts` stays as a convenience inside the database
- **The storage down.** `StabileoPrivacy.Keeper` publishes what waits every minute, spacing its attempts up to a quarter of an hour, finishes the executions ordered meanwhile, closes an open node whose database went back, and opens a held one once the reason is gone. No network wait happens inside a transaction. `Register.status/0` is what the health check, the inbox and the log say of it
- **Browser.** A usage "yes" stored without the current wording's version is no answer; a "no" holds. Nothing is kept before a yes. After an erasure the app clears the account state, the stored refresh token, the usage queue and its timer, the browser id, the account's yes and the last AI token grant it saw, in this tab and the other open ones. It keeps the local autosave, models not saved to the cloud, third-party AI keys and every "no". Trackers: on a shared model, an exam room or a sign-in code in the address, no SDK starts and the visit is not stored
- **Service cancellation and withdrawal.** A public form, reachable without signing in from the "BOTÓN DE BAJA DE SERVICIO" and "BOTÓN DE ARREPENTIMIENTO" links (and their translations) on the first screen of the home and register pages, at the foot of the public pages, in the editor's contact menu and in its sign-in dialog, also while sign-ups are closed, records the kind (cancellation or withdrawal only), the original time, the email and optional name, contract and details, and answers at once with the reference and a receipt carrying everything sent with the date and time. The same acknowledgement is mailed by an operator within 24 hours and recorded. It never reveals whether an account exists, never deletes anything by itself, and does not ask to sign in, create an account, answer a survey or go through a retention offer. An admin verifies the requester reasonably (Disposición 3/2026) and resolves it. Cancelling the service, withdrawing from a contract and erasing data stay separate kinds: a cancellation or withdrawal is not an erasure, and a privacy request is not a waiver of any right
- **Inbox.** The admin site lists requests page by page with kind, channel, status, open tasks and which milestone is late (acknowledgement, answer, review, tasks), and each request's tasks. A mail request whose account turns up later is linked; a verified erasure with no account is investigated system by system and closes as `no_account`. There is no mail transport: an admin sends the acknowledgement or the answer by hand and records when and how; preparing a draft never marks it sent
- **Access and copy.** A request of kind `access` is registered and tracked in the same inbox; the copy is prepared by an operator (`docs/privacy/requests-procedure.md`) and delivered through the verified channel. A self-service export is not part of this change
- **Identifier retention.** Every typed text of a closed request (contact and named addresses, notes, closing text, review and task notes) is purged `privacy_identifier_retention_days` after closure (setting, 30 by default, pending legal review); a closed or purged request accepts no new text. The record keeps typed codes. A daily job does the purge

## Data Model

| Table | Columns that matter | Ownership |
|-------|---------------------|-----------|
| `privacy_requests` | `reference` (unique, 12 characters without ambiguous symbols), `kind`, `channel`, `status` (`received`, `verified`, `restricted`, `needs_review`, `executed`, `closed`, `rejected`, `cancelled`), `received_at`, `ack_due_at`, `due_at`, `account_id` (nullable, nilified when the account goes), `account_hash` (SHA-256 of the account id, kept), `contact_email` and `subject_email` (purged), `verification_method`, `verification` (method, and Google's `auth_time` from the profile), `verified_at`, `restricted_at`, `executed_at`, `closed_at`, `receipt_sent_at` and `receipt_channel`, `answered_at` and `answer_channel`, `review_reasons` (list), `review_due_at`, `results` (category → `{count, action}`, and `review` → code → `{decision, basis, note, decided_at}`), `notes` (purged), `closing_code` (typed), `closing_reason` (purged), `assignee_id`, `identifiers_purged_at` | Created by the profile from the session's account, by the public form without account, or by an admin. `account_id` is set by the server, never taken from the requester |
| `privacy_request_tasks` | `request_id`, `system` (`meta`, `tiktok`, `x`, `google_ads`, `research_copies`, `mailbox`, `backups`, `server_logs`, `ai_provider`, `payment_processor`, `conversions_in_flight`, and one per review reason), `action` (`notify`, `verify`, `delete`, `decide`), `status`, `details` (counts, states and job ids, no identifiers), `due_at`, `completed_at`, `completed_by_id`, `evidence_kind` (typed, per status), `note` (at least ten characters to close; purged with the request) | Belongs to a request |
| `privacy_reauth_uses` | `code_hash` (SHA-256 of a spent re-authentication code, unique), `request_id`, `consumed_at` | Server only |
| `erased_accounts` | `account_hash` (SHA-256 hex of the account id, unique), `erased_at`, `expires_at` | Global, server only |
| `accounts.restricted_at` | Set by a privacy restriction; exam reads allow such an owner for started attempts only | — |

`accounts` rows are hard-deleted by an erasure, a deliberate exception to the soft-delete rule, as `assignments` already are. The foreign keys of `sessions`, `consents`, `projects`, `signup_sources`, `account_milestones`, `account_active_days`, `account_annotations`, `assignments` and `assignment_attempts` cascade; `feedback`, `admin_actions`, `institutions`, `admin_allowed_emails.added_by_id`, `account_annotations.updated_by_id` and `privacy_requests` nilify, and the erasure deletes or redacts what they would keep.

## Endpoints

Product: `/api/v1/privacy`, router `StabileoPrivacy.Router`.

| Method | Path | Auth | Rate limit | Success | Errors |
|--------|------|------|------------|---------|--------|
| `GET` | `/erasure/impact` | product token | 10/min per account | `200 {data: <impact>}` | 401 |
| `POST` | `/erasure` | product token | same bucket | `200 {data: <receipt>}`; body `{reauth_code, verifier, confirm: true}`; the code is spent once, and sent again it answers the request it opened; an open erasure of the account answers its existing receipt | 401, 403 `reauth_required` (code missing, expired, of another account or `sub`), 409 `reauth_used` (a code spent for another account), 422 `validation_error` (`confirm`) |
| `POST` | `/requests` | none | 5/min per address | `201 {data: <public receipt>}`; body `{kind: cancellation \| withdrawal, email, name?, contract?, details?, locale?}` | 422 `validation_error`, 429 |

Google re-authentication: `GET /api/v1/auth/google?attempt=…&purpose=reauth` opens Google with the account chooser (`prompt=select_account`) and asks for `auth_time` as an essential claim; Google documents no way to force a new password entry. The callback answers a code of type `user_oauth_reauth`, valid 120 seconds, naming the account found by `sub` only and carrying `auth_time` when Google sent it; `POST /api/v1/privacy/erasure` trades it with the verifier. No session is opened by the code.

Admin: `/api/v1/admin/privacy`, router `StabileoPrivacy.AdminRouter`, admin tokens.

| Method | Path | Success | Errors |
|--------|------|---------|--------|
| `GET` | `/requests` | `200 {data: [<request>], meta}`; `status` (`open` or one), `kind`, `overdue=true` (any late milestone, executed requests included), `limit`/`offset`; each row has `late` and `pending_tasks` | 401 |
| `POST` | `/requests` | `201 {data: <request>}`; `{kind, channel, received_at, due_at?, contact_email?, account_id?, account_email?, notes?}` | 401, 409 `identity_conflict` (the id and the address name different accounts), 409 `erasure_already_open`, 422 |
| `GET` | `/requests/:id` | `200 {data: <request> + tasks + match + review_options + bases}` | 401, 404 |
| `PUT` | `/requests/:id` | `200 {data}`; `assignee_id`, `due_at`, `notes`, `contact_email` while open; only `assignee_id` once closed or purged | 401, 404, 422 |
| `GET` | `/requests/:id/impact` | `200 {data: <impact>}` | 401, 404, 409 `no_account` |
| `POST` | `/requests/:id/verify` | `200 {data}`; `{method, note}` | 401, 404, 409, 422 |
| `POST` | `/requests/:id/link` | `200 {data}`; `{account_id}` or `{account_email}`; the account's address must match the one the request named | 401, 404, 409 `identity_conflict`, `account_already_linked`, `erasure_already_open`, `invalid_transition` |
| `POST` | `/requests/:id/no-account` | `200 {data}`; a verified erasure without account becomes `executed` with one task per system | 401, 404, 409 |
| `POST` | `/requests/:id/restrict` | `200 {data}` | 401, 404, 409 `not_verified`, 422 `blocked` with `details.blockers` |
| `POST` | `/requests/:id/execute` | `200 {data}`; `{confirm_reference}` must equal the reference | 401, 404, 409, 422 |
| `POST` | `/requests/:id/review` | `200 {data}`; `{code, decision, basis, note?, confirm_reference}` | 401, 404, 409 `not_in_review`, `review_decided`, 422 `decision_not_allowed` with `details.allowed`, 422 `validation_error` |
| `POST` | `/requests/:id/deliveries` | `200 {data}`; `{kind: receipt \| answer, at, channel}` | 401, 404, 409 `request_closed`, 422 |
| `POST` | `/requests/:id/close` | `200 {data}`; `{code, reason?}` | 401, 404, 409 `answer_missing`, `tasks_pending`, `invalid_transition`, `request_closed`, 422 |
| `PUT` | `/tasks/:id` | `200 {data}`; `{status, evidence_kind, note}`; never closes the request | 401, 404, 409 `request_closed`, `invalid_transition` (a review's task), 422 |

Every admin change writes its audit row in the same transaction.

`<impact>`: `{account: {exists, active, admin, google}, categories: [{key, count, action}], blockers: [code], reviews: [code], external: [{system, action, count}], warnings: [code]}`. Categories and actions are listed in `docs/privacy/data-map.md`. `<receipt>`: `{reference, kind, status, received_at, executed_at, results, review_reasons, pending: [system]}`. `<public receipt>`: `{reference, kind, received_at}`.

## Permissions

Profile endpoints act on the session's account only. The admin endpoints need an admin token. An admin cannot restrict or execute an erasure of an admin account or of their own account. Reactivating (`POST /admin/users/:id/enable`) an account with an open erasure answers 409 `erasure_in_progress`.

## Concurrency Invariants and Idempotency

- `privacy_requests.reference`: uniqueness, unique index; a colliding reference is drawn again.
- One open erasure per account: partial unique index on `account_id` where `kind = 'erasure'` and `status` is open. A second profile request answers the open one; a concurrent insert loses on the index and reads it back. Pinned by a duplicate-insert test.
- Lock order: the request row, then the account row, then the account's advisory locks, then its assignment rows. Writers of account data (project create, update and delete, assignment create, update and delete, exam start, save and submit, session create and rotation) take the account row `FOR SHARE` first and write nothing for a restricted or missing account. Reactivation takes the account row `FOR UPDATE`. Pinned by races with deterministic barriers on the real services.
- Re-authentication: a code is spent once (`privacy_reauth_uses.code_hash` unique, inserted with `ON CONFLICT DO NOTHING`); the same code twice at once opens one request.
- Conversion jobs: every write is `UPDATE … WHERE id IN … AND state IN …`, so a job that moved is never rewritten under a worker.
- Ledger: one writer at a time, under a lock, in the transaction of the step it tells. Entries are published in order, outside any transaction, by any number of processes: one already there with the same content is taken as published, and another content is a conflict that closes the node. An operation id ties the intent, the outcome and the request.
- Execution of an already executed or closed request is a no-op answering the stored receipt.
- `privacy_request_tasks`: unique `(request_id, system, action)`; tasks are upserted.
- `erased_accounts.account_hash`: unique; reconciling is idempotent.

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
| Owner of an exam with two students' attempts | Separable data gone, account and exams kept, `needs_review` with `third_party_attempts`; `erase` refused with the allowed decisions; the trigger refuses a direct delete; `pseudonymize` keeps both attempts |
| Started attempt while the owner is restricted; a new student | The started one saves and submits; the new one is refused |
| One review decided, another pending | The other stays pending; the account goes only after the last one |
| Feedback of a third party with the same contact email; a feedback row without account | Kept, counted under review |
| Jobs in every state, a mixed job, a job taken by a worker mid-erasure, an address reused by a later account | Waiting cancelled and scrubbed; completed scrubbed with a notify task; mixed keeps only the other events; the taken one in flight and settled later; the reused address's job under review |
| Error in the middle of execution | Nothing changed; the request stays `restricted`; retrying completes |
| Attempt start racing the execution | Either counted and blocking, or refused; never deleted silently |
| Sign-up after an erasure with the same Google account | A new account, no link to the old data |
| A whole database copied before two erasures and restored after them | The node stays held; reconciling from the register deletes one account and pseudonymizes the other, with their decisions; it opens once the operator reopens it, and the same copy restored again is held again |
| The process dies between the intent and the `COMMIT`, or between the `COMMIT` and the confirmation | Nothing erased on its own and the request left to decide; confirmed at the next check |
| The storage does not answer | From the profile: 200, `restricted`, `confirmed: false`. From the admin site: 503 `ledger_unavailable`, with the order kept. Nothing is erased until it answers, and then the node finishes |
| The storage does not answer and the service restarts | It opens if the machine did not restart, and stays held if it did |
| An erasure is in the database and not yet outside | It cannot be closed as done: 409 `register_pending` |
| `privacy_self_service_enabled` off | The profile shows the mail route; `POST /privacy/erasure` answers 409 `self_service_off` |
| A comment with the address arrives while its review is being decided | It stays; only the chosen ids are erased, also after a restore |
| An answer dated before the erasure finished, in the future or before the request | Does not close it: 409 `answer_before_action`; 422 on the date |
| A mail request with an id and an address of different accounts | 409 `identity_conflict` |
| Closing without the answer recorded, or with a task open | 409 `answer_missing` / `tasks_pending` |
| Admin registers a mail request for an unknown address | Request stored with `match: none`; no account revealed to the requester |
| Admin tries to erase an admin or themselves | 422 `blocked` with `admin_account` or `self` |
| Enable an account with an open erasure | 409 `erasure_in_progress` |
| Public cancellation form | 201 with a reference; no account looked up in the answer; any kind other than cancellation or withdrawal refused; 429 after the limit |
| Manual erasure script on the schema before the release | Dry run changes nothing; confirmed, it erases and redacts; any blocker refuses with nothing changed |
