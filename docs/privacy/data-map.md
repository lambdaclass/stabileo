# Data map

What an erasure does with each category, where it lives, what may stay and why, how it is checked, and what is still open. "Profile request" is the self-service erasure; "review" means the category waits for an admin decision and is never deleted automatically. Keys are those of the impact and of `scripts/privacy/erasure-diagnostic.sql`.

## In the database

| Category (key) | Where | Action | May stay, and why | Checked by | Open |
|----------------|-------|--------|-------------------|------------|------|
| Profile: email, name, Google subject and profile, company, job title, country, locale, sign-up and last IP, activity times (`profile`) | `accounts` | Row deleted | While in review, the row stays disabled with company, job title, country, Google names and picture, and IPs cleared; review `pseudonymize` replaces email, name and subject and keeps the row only for the assignments' own retention | `erasure_test.exs` | — |
| Sessions with IP and user agent (`sessions`) | `sessions` | Deleted (cascade); revoked at restriction | — | `erasure_test.exs` | — |
| Consent records with IP and user agent (`consents`) | `consents` | Deleted; optional ones recorded as withdrawn at restriction | — | `erasure_test.exs` | Whether a minimal record of terms acceptance must be kept after erasure is a legal decision |
| Cloud projects, active and deleted (`projects_active`, `projects_inactive`) | `projects` | Deleted | — | `erasure_test.exs` | Deleted projects from before this change still hold their names: `StabileoPrivacy.Release.neutralize_deleted_project_names(dry_run: false)` after review |
| Sign-up source (`signup_source`) | `signup_sources` | Deleted | — | `erasure_test.exs` | — |
| Milestones and active days (`milestones`, `active_days`) | `account_milestones`, `account_active_days` | Deleted | — | `erasure_test.exs` | — |
| Admin annotation (`annotation`) | `account_annotations` | Deleted | — | `erasure_test.exs` | — |
| Own comments: message, contact email, page, user agent, model link (`feedback`) | `feedback` | Deleted (the foreign key would only nullify them) | — | `erasure_test.exs` | — |
| Comments from other senders, or without account, with the same address (`feedback_same_email_other_sender`) | `feedback` | Review | Another person may own them; an address alone is not identification | `erasure_test.exs` | — |
| Public research forms with the same address (`research_forms_same_email`) | `autoresearch_submissions` | Review | No account link; contact, text, notes and IP hash may belong to someone else | `erasure_test.exs` | — |
| Own assignments without other students (`assignments`) | `assignments`, `assignment_attempts` | Deleted | — | `erasure_test.exs` | — |
| Assignments with other students, their attempts (`assignments_with_other_students`, `other_students_attempts`) | `assignments`, `assignment_attempts` | Review; the account row is kept so the cascade cannot delete other people's work | Students' and institutions' records | `erasure_test.exs`, `erasure_concurrency_test.exs` | Who decides, and how long grades must be kept, per institution |
| Own attempts on other teachers' assignments (`own_attempts_in_other_assignments`) | `assignment_attempts` | Review | The course's grade record | `erasure_test.exs` | Same |
| Admin audit rows naming the account, its projects or its comments (`audit_entries`) | `admin_actions` | Redacted: target and details replaced by a marker with the request id; action, admin and time kept | Admins' accountability | `erasure_test.exs` | — |
| Removed admin allowlist rows of the address (`allowlist_inactive`) | `admin_allowed_emails` | Deleted | — | `erasure_test.exs` | — |
| Active admin access (`blocker_admin_allowlist_active`) | `admin_allowed_emails` | Blocks the erasure | Another admin removes it first | `erasure_test.exs` | — |
| Advertising conversion jobs: hashed email and id, IP, user agent, click ids (`conversion_jobs`) | `oban_jobs` | Waiting: cancelled and scrubbed. Finished: scrubbed. Executing: left, with a task | A send that happened cannot be undone here | `erasure_test.exs` | — |
| Conversion jobs carrying other accounts (`conversion_jobs_shared`) | `oban_jobs` | Review, untouched | Other people's events | `erasure_test.exs` | — |
| Usage events of the requesting browser (`usage_events_this_browser`) | `usage_events` | Deleted when the profile request sends the browser's own id | — | `erasure_test.exs` | Events from other browsers cannot be attributed to the person; no reidentification table exists. They expire after 395 days |
| Privacy request record | `privacy_requests`, `privacy_request_tasks` | Kept: reference, dates, kind, channel, status, results, reasons | Proof that the request was handled | `privacy_request_test.exs` | How long to keep the record is a legal decision |
| Contact address and notes of a request | `privacy_requests` | Purged 30 days after closure (`privacy_identifier_retention_days`) | Needed to answer and to close tasks | `erasure_test.exs` | The 30 days are a technical default pending legal review |
| Erased account hash | `erased_accounts` | Kept until `privacy_backup_retention_days` (35 by default), then deleted | Erasing the account again if a backup is restored | `erasure_test.exs` | The default must be at least the real backup retention, which is not known yet |

## In the browser

| What | Action after a profile erasure | Stays |
|------|-------------------------------|-------|
| Refresh token, pending sign-in answer | Removed in this browser and announced to other tabs | — |
| Usage id (`stabileo-install-id`) | Removed; its events deleted on the server | — |
| Autosave, models never saved to the cloud, third-party AI keys, refusals of optional uses, advertising choice | — | Kept, on purpose |
| Other browsers and devices | Their session stops working at the next refresh | Their local data, until the person clears it; the receipt says how |

## Outside the database

See `external-register.md`.
