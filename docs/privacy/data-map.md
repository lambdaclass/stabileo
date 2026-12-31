# Data map

What an erasure does with each category, where it lives, what may stay and why, how it is checked, and what is still open. "Profile request" is the self-service erasure; "review" means the category waits for an admin decision and is never deleted automatically. Keys are those of the impact and of `scripts/privacy/erasure-diagnostic.sql`.

## In the database

| Category (key) | Where | Action | May stay, and why | Checked by | Open |
|----------------|-------|--------|-------------------|------------|------|
| Profile: email, name, Google subject and profile, company, job title, country, locale, sign-up and last IP, activity times (`profile`) | `accounts` | Row deleted once every review is decided | While a review is open, the row stays disabled and restricted with company, job title, country, Google names and picture, and IPs cleared. When other people's exam attempts or kept attempts hang from it, it is pseudonymized (email, name and subject replaced) and kept only for the exams' own retention | `erasure_test.exs` | — |
| Sessions with IP and user agent (`sessions`) | `sessions` | Deleted (cascade); revoked at restriction | — | `erasure_test.exs` | — |
| Consent records with IP and user agent (`consents`) | `consents` | Deleted; optional ones recorded as withdrawn at restriction | — | `erasure_test.exs` | Whether a minimal record of terms acceptance must be kept after erasure is a legal decision |
| Cloud projects, active and deleted (`projects_active`, `projects_inactive`) | `projects` | Deleted | — | `erasure_test.exs` | Deleted projects from before this change still hold their names: `StabileoPrivacy.Release.neutralize_deleted_project_names(dry_run: false)` after review |
| Sign-up source (`signup_source`) | `signup_sources` | Deleted | — | `erasure_test.exs` | — |
| Milestones and active days (`milestones`, `active_days`) | `account_milestones`, `account_active_days` | Deleted | — | `erasure_test.exs` | — |
| Admin annotation (`annotation`) | `account_annotations` | Deleted | — | `erasure_test.exs` | — |
| Stabileo AI balance, its movements and the metadata of each request: model, tokens, cost, OpenRouter's generation id (`ai_balance_entries`, `ai_requests`) | `ai_balances`, `ai_ledger_entries`, `ai_requests` | Deleted, also when the account stays under review or pseudonymized. An answer still running when the account is erased writes nothing back | What was asked and answered is never stored | `erasure_test.exs`, `requests_test.exs` | — |
| Purchases of AI balance, and payments under way (`ai_purchases`) | `ai_payments` | Review `ai_purchases`: erase them, or keep them and pseudonymize the account. Attempts that failed or expired are deleted. A payment confirmed after the restriction is still recorded | Accounting record of money received | `erasure_test.exs`, `restore_test.exs`, `payments_test.exs` | Whether and how long a purchase must be kept, and what happens to unused balance, are legal decisions |
| Subscriptions, credit packs and credits (`subscriptions`, `payments`) | `billing_customers`, `billing_subscriptions`, `billing_orders`, `ai_credit_*`, `ai_scheduled_grants`, `ai_spend_*` | Deleted. A job left in the same transaction ends the subscription and any unpaid checkout at Paddle (`StabileoBilling.Workers.CloseErased`) |
| Payments and refunds (accounting) | `billing_transactions`, `billing_adjustments`, `billing_issues` | Kept without the account: amounts, dates, country and Paddle's ids. Applied notifications in `billing_events` lose their content |
| Own comments: message, contact email, page, user agent, model link (`feedback`) | `feedback` | Deleted (the foreign key would only nullify them) | — | `erasure_test.exs` | — |
| Comments from other senders, or without account, with the same address (`feedback_same_email_other_sender`) | `feedback` | Review `feedback_same_email`: erase or keep, with a typed basis | Another person may own them; an address alone is not identification | `erasure_test.exs` | — |
| Public research forms with the same address (`research_forms_same_email`) | `autoresearch_submissions` | Review `research_form_same_email`: erase or keep | No account link; contact, text, notes and IP hash may belong to someone else | `erasure_test.exs` | — |
| Own assignments without other students (`assignments`) | `assignments`, `assignment_attempts` | Deleted | — | `erasure_test.exs` | — |
| Assignments with other students, their attempts (`assignments_with_other_students`, `other_students_attempts`) | `assignments`, `assignment_attempts` | Never deleted with the account. Review `third_party_attempts` allows only pseudonymizing the account; the trigger `accounts_keep_others_attempts` refuses the delete in any case. Started attempts can be finished while the owner is restricted; new ones are refused | Students' and institutions' records | `erasure_test.exs`, `erasure_concurrency_test.exs`, `restore_test.exs` | How long grades must be kept, per institution |
| Own attempts on other teachers' assignments (`own_attempts_in_other_assignments`) | `assignment_attempts` | Review `attempts_in_other_assignments`: erase them, or keep them and pseudonymize the account | The course's grade record | `erasure_test.exs` | Same |
| Admin audit rows naming the account, its projects or its comments (`audit_entries`) | `admin_actions` | Redacted: target and details replaced by a marker with the request id; action, admin and time kept | Admins' accountability | `erasure_test.exs` | — |
| Removed admin allowlist rows of the address (`allowlist_inactive`) | `admin_allowed_emails` | Deleted | — | `erasure_test.exs` | — |
| Active admin access (`blocker_admin_allowlist_active`) | `admin_allowed_emails` | Blocks the erasure | Another admin removes it first | `erasure_test.exs` | — |
| Advertising conversion jobs whose events name the account id (`conversion_jobs`) | `oban_jobs` | Waiting: cancelled and scrubbed. Finished: scrubbed. Each write only if the job is still in the state it was read in; a job a worker took meanwhile is in flight and settled later. Every worker drops events of a restricted or deleted account right before sending | A send that happened cannot be undone here: `completed` means the provider accepted it | `erasure_test.exs`, `suppression_test.exs` | — |
| Conversion jobs carrying other accounts too (`conversion_jobs_mixed`) | `oban_jobs` | Only this account's events removed | Other people's events | `erasure_test.exs` | — |
| Conversions matched only by the email hash, or by it with another account's id (`conversion_jobs_conflict`) | `oban_jobs` | Review `conversion_identity_conflict`: scrub or keep | An address can belong to two accounts at different times | `erasure_test.exs`, `erasure_diagnostic_test.exs` | — |
| Usage events of browsers | `usage_events` | Not touched | They carry a random browser id and no account; a browser can be shared and the id proves nobody's identity. The erasure makes the browser forget its id, so nothing links them to anyone | `erasure_test.exs` | Whether such events are personal data is a legal assessment. They expire after 395 days |
| Privacy request record | `privacy_requests`, `privacy_request_tasks` | Kept: reference, dates, kind, channel, status, outcome, typed closing code, review decisions with their typed basis, evidence kinds, when and how the acknowledgement and the answer were sent, the account id's hash | Proof that the request was handled | `privacy_request_test.exs` | How long to keep the record is a legal decision |
| Typed text of a request: contact and named addresses, notes, closing text, review and task notes | `privacy_requests`, `privacy_request_tasks` | Purged 30 days after closure (`privacy_identifier_retention_days`); a closed or purged request accepts no new text | Needed to answer and to close tasks | `erasure_test.exs`, `privacy_request_test.exs` | The 30 days are a technical default pending legal review |
| Spent re-authentication codes | `privacy_reauth_uses` | SHA-256 of the code and the request it opened | So the same code cannot act twice | `erasure_controller_test.exs`, `erasure_concurrency_test.exs` | — |
| Erased account hash | `erased_accounts` | Kept until `privacy_backup_retention_days` (35 by default), then deleted | Reported in the impact; the restore relies on the register instead | `erasure_test.exs` | — |

## Outside the database, kept by Stabileo

| What | Where | Kept | Why | Checked by | Open |
|------|-------|------|-----|------------|------|
| Erasure ledger: request reference, account id hash, stage, outcome, review reasons and decisions | `privacy_ledger_entries`, and a private bucket outside the machine | Not removed today | Erasing again after a whole-database restore; the service will not start while the two disagree | `restore_test.exs`, `register_test.exs` | The bucket is infrastructure; how long to keep it is a decision pending (`restore.md`) |

## In the browser

| What | Action after a profile erasure | Stays |
|------|-------------------------------|-------|
| Refresh token, pending sign-in answer | Removed in this browser and announced to other tabs | — |
| Usage id (`stabileo-install-id`), queued events and their timer | Removed and stopped, here and in other open tabs; nothing sent afterwards creates a new id | — |
| Last AI token grant seen, by account id (`stabileo.ai.tokens-seen`) | The erased account's entry is removed | Entries of other accounts used in this browser |
| A usage "yes" | Forgotten with the account | A "no" stays |
| Autosave, models never saved to the cloud, third-party AI keys, refusals of optional uses, advertising choice | — | Kept, on purpose |
| Other browsers and devices | Their session stops working at the next refresh | Their local data, until the person clears it; the receipt says how |

## Outside the database

See `external-register.md`.
