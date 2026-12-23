# Privacy requests and erasure

How Stabileo handles erasure, access, objection, service cancellation and withdrawal. The design is in `specs/services/privacy.md`; this folder is for the people who run it.

| Document | For |
|----------|-----|
| `requests-procedure.md` | Answering a request that arrives by mail, today, step by step, with templates |
| `data-map.md` | What an erasure does with each category of data, and what may stay |
| `external-register.md` | Systems outside the database, what they may hold, and what is verified |
| `restore.md` | The erasure ledger, the boot gate, and what to do after restoring a backup |
| `scripts/privacy/erasure-diagnostic.sql` | Read-only counts for one account, for an operator with database access |
| `scripts/privacy/manual-erasure.sql` | An urgent erasure before the release: dry run by default, refuses whenever other people's data or a decision is involved |

## What the product does

- Profile → Privacy and data → "Delete my account and my data": impact preview, explicit confirmation, fresh Google confirmation of the same account, request code and receipt. Not blocked by new terms.
- Admin → Privacy requests: register mail requests with their original date (refusing an id and an address that name different accounts), link an account found later, verify, restrict, see the impact, execute after typing the reference, decide each review on its own with a typed basis, investigate an erasure with no account system by system, close each task with evidence, record when the acknowledgement and the answer were really sent, and close with a typed outcome only after the answer.
- Other people's exam submissions are never deleted with an account: the review can only pseudonymize it, and a trigger on `accounts` refuses the delete. Students who started a restricted teacher's exam can finish it.
- Writers of account data (projects, sessions, exams, assignments) take the account's lock before their own, in the order the erasure takes them; each conversion worker re-checks the account right before sending.
- The home page's first screen, the foot of every public page and the editor's contact menu: "BOTÓN DE BAJA DE SERVICIO" and "BOTÓN DE ARREPENTIMIENTO" (translated), with no account needed and a code at once.
- Usage data and account activity are opt-in at both sign-ups; a "yes" an older form stored by default is no answer, in the browser and on the account; nothing is kept before a yes. Advertising attribution is kept only with advertising consent; Global Privacy Control wins over an earlier acceptance; on shared-model, exam or sign-in addresses no SDK starts and the visit is not stored.
- Research downloads are suspended until `research_downloads_enabled` is turned on.

## Settings

| Setting | Default | Meaning |
|---------|---------|---------|
| `privacy_identifier_retention_days` | 30 | Days after closure before a request's contact address and notes are purged |
| `privacy_backup_retention_days` | 35 | Days an erased account's hash is kept in the database's own `erased_accounts`; the ledger outside the database keeps its entries regardless (`restore.md`) |
| `research_downloads_enabled` | off | Whether admins may download projects whose owners allow research |

Both day counts are technical defaults pending legal and infrastructure confirmation. They are set with `StabileoRepo.Features` from a release console.

## Deploying

0. Nothing new to configure for the deploy: the ledger's key is derived from `SECRET_KEY_BASE` (`PRIVACY_LEDGER_KEY` may override it) and the file goes to `/srv/stabileo/privacy-ledger/erasures.log` (`PRIVACY_LEDGER_PATH` may move it). Each deploy, running outside the service's sandbox, starts the file on a database that never erased anything and appends what the database has and the file lacks. For the service itself to append right after each erasure, the existing server needs once, as root: `systemctl edit stabileo-backend` with `[Service]` and `ReadWritePaths=-/srv/stabileo/privacy-ledger`, then `systemctl restart stabileo-backend`; new servers get it from cloud-init. Until then the ledger is as current as the last deploy, and the service logs it. See `restore.md`.
1. The migrations add four tables and their indexes, concurrently, a `restricted_at` column on `accounts` and the trigger that refuses deleting an account other people's attempts hang from; nothing existing is rewritten or purged.
2. The terms version moves to 2026-12-22: signed-in users are asked to accept the new terms on their next visit, and the prompt also offers to delete the account. Set `LEGAL_VERSION` and `@terms_version` to the real publication date if it differs.
3. Existing usage grants made by the old default-on sign-up read as "no decision", so account activity stops being recorded for those accounts until they opt in. Refusals stay.
4. Optional, after review: `bin/stabileo eval 'StabileoPrivacy.Release.neutralize_deleted_project_names()'` counts deleted projects that still have a name; `neutralize_deleted_project_names(dry_run: false)` clears them.
5. The service refuses to start only when the ledger shows a database older than an erasure it recorded, or a tampered line; a missing ledger or one it cannot write is logged as an error.
6. After restoring any backup: `restore.md`. If the ledger shows erasures the restored database lacks, neither the deploy nor the service start until `StabileoPrivacy.Release.reconcile_after_restore()` has run.
7. Optional, after review: `neutralize_research_download_audit()` counts research-download audit rows that still carry details; with `dry_run: false` it clears them.

## Rolling back

Rolling back the code does not bring back erased data, and must not: no step restores accounts. The new tables and the column can stay; the previous code ignores them. The trigger also stays unless its migration is rolled back: it only refuses a delete the previous code could make by cascading other students' attempts. The ledger file stays where it is, and a later redeploy checks it again. If the terms version is rolled back, users who accepted 2026-12-22 are not asked again.

## Open points outside the code

Decisions for management and counsel are tracked privately, not in this repository. They include: registration of the controller and databases with the AAIP; whether an EU representative is required (GDPR art. 27) and, separately, a DPO; the record of processing; contracts with processors and joint controllers; transfers from Argentina and the EEA; students and minors; how long to keep request records, terms acceptance and accounting records; AI providers in production; incident response; and whether a data protection impact assessment is needed. None of them is resolved by this code.
