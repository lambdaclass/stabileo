# Restoring a backup without bringing erased people back

A backup taken before an erasure holds the erased account, its projects, its comments, its
conversion jobs and the audit rows that named it, and no trace of the request. Restoring it would
undo the erasure. What prevents that is a record kept outside the database.

## The ledger

`StabileoPrivacy.Ledger` appends one line per erasure stage to `PRIVACY_LEDGER_PATH`, signed with
an HMAC under `PRIVACY_LEDGER_KEY`: the request reference, the SHA-256 of the account id, the stage
(`separable` while reviews are pending, `final` once the account is deleted or pseudonymized), the
outcome, the review reasons and the decisions. No email, name or free text. The first line is a
genesis line written once.

A line is appended after its transaction commits. If the service stops in between, the daily
retention (and every boot) appends what the database has and the file lacks.

### What the infrastructure must guarantee

None of this can be checked from the code, and the restore is only safe if it holds:

- the file does not live on the database's volume or inside what database backups copy;
- the file has its own backup, kept at least as long as any database backup;
- `PRIVACY_LEDGER_KEY` is kept apart from both, like the other deploy secrets;
- after restoring the database, the ledger used is the newest one, not one restored with it.

Until these are confirmed, treat a restore as unsafe and keep the service down until the steps
below pass.

## The gate

In production (`config :stabileo_privacy, gate: true`) the application refuses to start when the
ledger is missing, its first line is not the genesis, a line's signature fails, or it records a
stage the database does not have. The message names the next step.

The deploy runs `StabileoPrivacy.Release.init_ledger_if_fresh()`, which writes the genesis line only
when no erasure was ever recorded in the database. A ledger that disappears later is never
recreated empty: restore it from its own backup.

## After restoring a database backup

1. Keep the endpoint and the workers stopped (the gate does this on its own if the service is
   started too early).
2. Put the newest ledger file in place.
3. Run `bin/stabileo eval 'StabileoPrivacy.Release.check_ledger()'`. `{:restore_needed, entries}`
   lists the stages the restored database lacks.
4. Run `bin/stabileo eval 'StabileoPrivacy.Release.reconcile_after_restore()'`. For each pending
   entry it recreates the request record, and if the account is back it repeats the erasure with
   the same steps as the first pass: audit rows redacted, conversion jobs cancelled or scrubbed,
   own comments and inactive allowlist rows deleted, the review decisions applied, and the account
   deleted or pseudonymized. It ends by checking again and answers `{:ok, %{replayed: n}}` only if
   the ledger and the database agree.
5. Start the service. The gate passes.

A manual erasure made with `scripts/privacy/manual-erasure.sql` before the release is in the ledger
only once `StabileoPrivacy.Release.import_manual_erasure/3` has recorded it.

`StabileoPrivacy.RestoreTest` does this against a whole local database copied before two erasures
and restored after them.

## What it does not cover

- Usage events of browsers carry a random browser id and no account; they are not erased by
  account and are not in the ledger.
- Copies outside the database (mail, logs, files downloaded by admins, providers' systems) are
  the request's tasks, not the ledger's.
- How long ledger entries are kept is not decided: today they are never removed. The retention of
  backups, and so of the ledger, is a decision pending for management and counsel.
