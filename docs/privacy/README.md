# Privacy requests and erasure

How Stabileo handles erasure, access, objection, service cancellation and withdrawal. The design is in `specs/services/privacy.md`; this folder is for the people who run it.

| Document | For |
|----------|-----|
| `requests-procedure.md` | Answering a request that arrives by mail, today, step by step, with templates |
| `data-map.md` | What an erasure does with each category of data, and what may stay |
| `external-register.md` | Systems outside the database, what they may hold, and what is verified |
| `scripts/privacy/erasure-diagnostic.sql` | Read-only counts for one account, for an operator with database access |

## What the product does

- Profile → Privacy and data → "Delete my account and my data": impact preview, explicit confirmation, fresh Google confirmation of the same account, request code and receipt. Not blocked by new terms.
- Admin → Privacy requests: register mail requests with their original date, verify, restrict, see the impact, execute after typing the reference, resolve reviews, close external tasks with evidence, record when an answer was really sent.
- Every public page and the editor's contact menu: "BOTÓN DE BAJA DE SERVICIO" and "BOTÓN DE ARREPENTIMIENTO" (translated), with no account needed and a code at once.
- Usage data and account activity are opt-in at both sign-ups; advertising attribution is kept only with advertising consent; Global Privacy Control wins over an earlier acceptance; no tracker sees shared-model, exam or sign-in addresses.
- Research downloads are suspended until `research_downloads_enabled` is turned on.

## Settings

| Setting | Default | Meaning |
|---------|---------|---------|
| `privacy_identifier_retention_days` | 30 | Days after closure before a request's contact address and notes are purged |
| `privacy_backup_retention_days` | 35 | Days an erased account's hash is kept to erase it again after a restore; must be at least the real backup retention |
| `research_downloads_enabled` | off | Whether admins may download projects whose owners allow research |

Both day counts are technical defaults pending legal and infrastructure confirmation. They are set with `StabileoRepo.Features` from a release console.

## Deploying

1. The migrations add three tables and their indexes, concurrently; nothing existing is rewritten or purged.
2. The terms version moves to 2026-12-22: signed-in users are asked to accept the new terms on their next visit, and the prompt also offers to delete the account. Set `LEGAL_VERSION` and `@terms_version` to the real publication date if it differs.
3. Existing usage grants made by the old default-on sign-up read as "no decision", so account activity stops being recorded for those accounts until they opt in. Refusals stay.
4. Optional, after review: `bin/stabileo eval 'StabileoPrivacy.Release.neutralize_deleted_project_names()'` counts deleted projects that still have a name; `neutralize_deleted_project_names(dry_run: false)` clears them.
5. After restoring any backup, before reopening the service: `bin/stabileo eval 'StabileoPrivacy.Release.reapply_erasures()'`.

## Rolling back

Rolling back the code does not bring back erased data, and must not: no step restores accounts. The new tables can stay; the previous code ignores them. If the terms version is rolled back, users who accepted 2026-12-22 are not asked again.

## Open points outside the code

Decisions for management and counsel are tracked privately, not in this repository. They include: registration of the controller and databases with the AAIP; whether an EU representative is required (GDPR art. 27) and, separately, a DPO; the record of processing; contracts with processors and joint controllers; transfers from Argentina and the EEA; students and minors; how long to keep request records, terms acceptance and accounting records; AI providers in production; incident response; and whether a data protection impact assessment is needed. None of them is resolved by this code.
