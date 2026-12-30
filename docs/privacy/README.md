# Privacy requests and erasure

How Stabileo handles erasure, access, objection, service cancellation and withdrawal. The design is in `specs/services/privacy.md`; this folder is for the people who run it.

| Document | For |
|----------|-----|
| `requests-procedure.md` | Answering a request that arrives by mail, today, step by step, with templates |
| `data-map.md` | What an erasure does with each category of data, and what may stay |
| `external-register.md` | Systems outside the database, what they may hold, and what is verified |
| `restore.md` | The erasure ledger and its register outside the machine, their one-time setup, the boot gate, and what to do after restoring a backup |
| `scripts/privacy/erasure-diagnostic.sql` | Read-only counts for one account, for an operator with database access |
| `scripts/privacy/manual-erasure.sql` | **Suspended**: it refuses to erase outside its tests (`requests-procedure.md`) |

## What the product does

- Profile → Privacy and data → "Delete my account and my data": impact preview, explicit confirmation, fresh Google confirmation of the same account, request code and receipt. Not blocked by new terms.
- Admin → Privacy requests: register mail requests with their original date (refusing an id and an address that name different accounts), link an account found later, verify, restrict, see the impact, execute after typing the reference, decide each review on its own with a typed basis, investigate an erasure with no account system by system, close each task with evidence, record when the acknowledgement and the answer were really sent, and close with a typed outcome only after the answer; a cancellation or a withdrawal, only with its acknowledgement and code too, keeping any delay.
- Other people's exam submissions are never deleted with an account: the review can only pseudonymize it, and a trigger on `accounts` refuses the delete. Students who started a restricted teacher's exam can finish it.
- Writers of account data (projects, sessions, exams, assignments) take the account's lock before their own, in the order the erasure takes them; each conversion worker re-checks the account right before sending.
- "BOTÓN DE BAJA DE SERVICIO" and "BOTÓN DE ARREPENTIMIENTO" (translated), with no account needed and a code at once: on the first screen of the home page and of the register page, at the foot of the public pages, in the editor's contact menu, and in the editor's sign-in and sign-up dialog. They do not depend on sign-ups being open, nor on the service being out of its hold. See "Cancellation and withdrawal: scope and limits".
- Usage data and account activity are opt-in at both sign-ups; a "yes" an older form stored by default is no answer, in the browser and on the account; nothing is kept before a yes. Advertising attribution is kept only with advertising consent; Global Privacy Control wins over an earlier acceptance; on shared-model, exam or sign-in addresses no SDK starts and the visit is not stored.
- Research downloads are suspended until `research_downloads_enabled` is turned on.

## Cancellation and withdrawal: scope and limits

What is there, checked by `web/e2e/privacy-requests.spec.ts` on a phone (390 px) and on a desktop, with sign-ups open and closed:

| Where a visit starts | Where the two links are |
|----------------------|-------------------------|
| Home page, `/register` | First screen, under the header, without opening anything |
| Other public pages | Foot of the page |
| Editor, opened directly | Contact menu of the header: one click away |
| Sign-in and sign-up dialog of the editor | In the dialog |

Limits:

- In the editor the links are not on the first screen, but one click away. The header has no room for them on a phone.
- An exam room hides the contact menu while the exam is locked.
- They belong to the `accounts` feature of the build, on in production. A build without accounts has no form to send.
- The form records the request and gives a code. It does not cancel anything: a person has to verify and resolve it, and no mail leaves on its own.
- There is no paid contract in this code yet. When one is sold, its checkout and its account page need the links too.

Pending, for counsel, and not settled by this change: whether "one click away" meets the prominence that Disposición 954/2025 asks of the first access when that first access is the editor; whether both links apply to a free service; which identity checks are reasonable under Disposición 3/2026; and who answers within the 24 hours, and how, outside working days.

## How both erasures are tested

- `make e2e.privacy.integrated` drives a browser over both sites, this backend and a database made for the run, intercepting nothing: from the profile (cancelling, another person's Google account, the confirmation, the receipt, the rows), with the storage of the register going down in the middle, under outdated terms, and from a user's page in the admin site up to a review and the closure. It is run by hand; CI does not.
- CI runs the same screens with the API answered in the test (`web/e2e/privacy-requests.spec.ts`, `web/e2e-admin/privacy-inbox.spec.ts`), and the rules of the server in `backend/apps/stabileo_privacy/test`.

## Settings

| Setting | Default | Meaning |
|---------|---------|---------|
| `privacy_identifier_retention_days` | 30 | Days after closure before a request's contact address and notes are purged |
| `privacy_backup_retention_days` | 35 | Days an erased account's hash is kept in the database's own `erased_accounts`; the ledger keeps its entries regardless (`restore.md`) |
| `privacy_self_service_enabled` | on | Whether the profile erases accounts. Off, it shows the mail route and the admin site erases: "Opening the admin site first" |
| `research_downloads_enabled` | off | Whether admins may download projects whose owners allow research |

Both day counts are technical defaults pending legal and infrastructure confirmation. They are set with `StabileoRepo.Features` from a release console.

## Deploying

0. **Once per environment, before the first deploy of this version can pass**: the bucket, its lock rule, two tokens, a key, their settings, and `infra/ansible/privacy-register-setup.yml` run as root (`restore.md`, "Setting it up, once per environment"). Until then the deploy fails before stopping anything and the release in service keeps running. Deploys never create the register.
1. The migrations add six tables and their indexes, concurrently, a `restricted_at` column on `accounts` and the trigger that refuses deleting an account other people's attempts hang from; nothing existing is rewritten or purged.
2. The terms version moves to 2026-12-28: signed-in users are asked to accept the new terms on their next visit, and the prompt also offers to delete the account. That date is not approved yet: see "Publishing the terms".
3. Existing usage grants made by the old default-on sign-up read as "no decision", so account activity stops being recorded for those accounts until they opt in. Refusals stay.
4. Optional, after review: `bin/stabileo eval 'StabileoPrivacy.Release.neutralize_deleted_project_names()'` counts deleted projects that still have a name; `neutralize_deleted_project_names(dry_run: false)` clears them.
5. The service starts held, and opens only when the register outside the machine and the database agree, or on an ordinary restart while the register does not answer (`restore.md`, "The gate"). While held it runs no background job and answers 503 to everything but health and the reception of cancellation and withdrawal requests.
6. After restoring any backup: `restore.md`, before opening the site.
7. Optional, after review: `neutralize_research_download_audit()` counts research-download audit rows that still carry details; with `dry_run: false` it clears them.

## Opening the admin site first

The admin site and the profile erase through the same code, the same ledger and the same register, so there is no lighter version of either: without the bucket and its setup nothing erases, from anywhere. What can be separated is who uses it. After the setup and the deploy, as `app`:

```sh
bin/stabileo eval 'StabileoPrivacy.Release.self_service(false)'   # the profile shows the mail route
bin/stabileo eval 'StabileoPrivacy.Release.self_service(true)'    # and this opens it, with no deploy
```

Run the first one before opening the traffic if only the admin site is wanted at the beginning. It takes effect at once and closes nothing already ordered. It is worth it to run the first real requests with a person watching each step; it does not make the release available earlier.

**The deploy does not process the requests received before it.** Each one is registered from the admin site with its original reception time and follows `requests-procedure.md`.

## Publishing the terms

One step, once the effective date is approved, in one commit before merging:

1. The same date in `LEGAL_VERSION` (`web/src/lib/legal/legal.ts`), `@terms_version` (`backend/apps/stabileo_auth/lib/stabileo_auth/consents.ex`), and `PRIVACY_VERSION`; `updated` in the terms, privacy, usage-data and refunds pages (`web/src/lib/blog/pages/`); and the effective-date sentence of the terms and the privacy policy in every language (there and in `web/src/lib/blog/translations/*/page-{terms,privacy}.ts`).
2. `make shell`, then in `web/`: `npx vitest run --project unit --maxWorkers=4 src/lib/legal/__tests__`. It fails if the site, the server, a page or the sentence of any language disagree, and names which.

Leave `@usage_version` and `USAGE_CONSENT_VERSION` as they are: they version another text, and changing them would ask everyone again.

## Rolling back

Going back to a release from before this change is refused once there is a request, a restricted or erased account, or an entry in the ledger: `restore.md`, "Rolling back".

Rolling back the code does not bring back erased data, and must not: no step restores accounts. The new tables and the column can stay; the previous code ignores them. The trigger also stays unless its migration is rolled back: it only refuses a delete the previous code could make by cascading other students' attempts. The register stays where it is, and a later redeploy compares with it. If the terms version is rolled back, users who accepted 2026-12-28 are not asked again.

## Open points outside the code

Decisions for management and counsel are tracked privately, not in this repository. They include: registration of the controller and databases with the AAIP; whether an EU representative is required (GDPR art. 27) and, separately, a DPO; the record of processing; contracts with processors and joint controllers; transfers from Argentina and the EEA; students and minors; how long to keep request records, terms acceptance and accounting records; AI providers in production; incident response; and whether a data protection impact assessment is needed. None of them is resolved by this code.
