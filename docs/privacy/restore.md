# Restoring a backup without bringing erased people back

A backup taken before an erasure holds the erased account, its projects, its comments, its
conversion jobs and the audit rows that named it, and no trace of the request. Restoring it would
undo the erasure. What prevents that is a record kept outside the database.

## The ledger

`StabileoPrivacy.Ledger` appends one line per erasure stage to `PRIVACY_LEDGER_PATH` (by default
`/srv/stabileo/privacy-ledger/erasures.log`), signed with an HMAC under a key derived from
`SECRET_KEY_BASE`, or `PRIVACY_LEDGER_KEY` when set: the request reference, the SHA-256 of the account id, the stage
(`separable` while reviews are pending, `final` once the account is deleted or pseudonymized), the
outcome, the review reasons and the decisions. No email, name or free text. The first line is a
genesis line written once.

A line is appended after its transaction commits. Whatever the service could not append (it
stopped in between, or its sandbox does not let it write there) is appended by every deploy, which
runs `StabileoPrivacy.Release.sync_ledger()` outside the sandbox, and by the daily retention when
it can.

The service runs with `ProtectSystem=strict`. To write the ledger itself it needs
`ReadWritePaths=-/srv/stabileo/privacy-ledger`, which `infra/systemd/stabileo-backend.service` and
cloud-init give new servers. An existing server needs it once, as root:

```sh
systemctl edit stabileo-backend   # add: [Service] / ReadWritePaths=-/srv/stabileo/privacy-ledger
systemctl restart stabileo-backend
```

Until then the ledger is as current as the last deploy, and the service logs `ledger_behind`.

### What the infrastructure must guarantee

None of this can be checked from the code, and the restore is only safe if it holds:

- the file does not live on the database's volume or inside what database backups copy;
- the file has its own backup, kept at least as long as any database backup;
- the key (`SECRET_KEY_BASE`, or `PRIVACY_LEDGER_KEY`) is kept apart from both, like the other
  deploy secrets;
- after restoring the database, the ledger used is the newest one, not one restored with it.

Until these are confirmed, treat a restore as unsafe and keep the service down until the steps
below pass.

## The gate

In production (`config :stabileo_privacy, gate: true`) the application refuses to start when the
ledger records a stage the database does not have, or a line's signature fails or its first line
is not the genesis. The message names the next step. A ledger that is missing, unreadable or that
the service cannot write to is logged as an error and does not stop the service.

The deploy runs `init_ledger_if_fresh()`, which writes the genesis line only when no erasure was
ever recorded in the database, and fails the deploy when the database has erasures and the file is
missing: restore the file from its own backup. Then it runs `sync_ledger()`, which fails the deploy
on a restored database or a tampered line.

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
only once `StabileoPrivacy.Release.import_manual_erasure/2` has recorded it. Until then, whoever
restores a copy goes through the receipts in the case file first (`requests-procedure.md`, step 6).

`StabileoPrivacy.RestoreTest` does this against a whole local database copied before two erasures
and restored after them.

## What it does not cover

- Usage events of browsers carry a random browser id and no account; they are not erased by
  account and are not in the ledger.
- Copies outside the database (mail, logs, files downloaded by admins, providers' systems) are
  the request's tasks, not the ledger's.
- How long ledger entries are kept is not decided: today they are never removed. The retention of
  backups, and so of the ledger, is a decision pending for management and counsel.
