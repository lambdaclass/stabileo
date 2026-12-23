# Restoring a backup without bringing erased people back

A backup taken before an erasure holds the erased account, its projects, its comments, its
conversion jobs and the audit rows that named it, and no trace of the request. Restoring it would
undo the erasure. What prevents that is a record kept outside the database, and a node that does
not work until it has compared the two.

## The two files

| File | Default | Holds |
|------|---------|-------|
| Ledger, `PRIVACY_LEDGER_PATH` | `/srv/stabileo/privacy-ledger/erasures.log` | One signed line per step, numbered and chained to the one before |
| Witness, `PRIVACY_LEDGER_WITNESS_PATH` | `/srv/stabileo/privacy-witness/head` | The number and signature of the ledger's last line |

A line has the request's reference, the SHA-256 of the account id, the stage (`restricted`,
`separable` while reviews are pending, `final` once the account is deleted or pseudonymized), the
outcome, the dates and each review decision with the internal ids it erased. No email, name or free
text.

An erasure writes its **intent**, synced to disk, as the last thing before its `COMMIT`. If the
intent cannot be written nothing is erased and the answer is 503 `ledger_unavailable`. After the
`COMMIT` it writes the **confirmation**. If the process dies in between:

- the database has the step: the next check finds it by its operation id and confirms it;
- the database does not have it: the intent is **uncertain**. It never erases anything on its own.
  Reconciling restricts the account and leaves the request for a person to decide. Every
  reconciliation names it in `uncertain`, and the inbox marks it, until a later step of that same
  request is confirmed. Look at the account: if the step is missing, repeat it from the inbox.

A restriction is different: it protects the person, so it is applied even when the ledger cannot be
written, and the ledger catches up later.

## Setting up a server, once

Creating the ledger is an operator's act. No deploy does it, because a deploy cannot tell a new
environment from one that lost its files. As root, once per server:

```sh
cd infra/ansible
ansible-playbook -i inventory.yml -u root privacy-ledger-setup.yml -e first_use=true -e release_dir=/srv/stabileo/tmp-<sha>
```

It creates both directories for the `app` user, adds a systemd drop-in with `ReadWritePaths` for
them (the service runs with `ProtectSystem=strict`), reloads systemd, and creates the two files
with the release in `release_dir`. It does not restart the service: deploy again afterwards.

**The first deploy of this version fails until that has run.** The deploy checks, before stopping
the release in service, that both paths are writable for the unit, that no unit change is waiting
for a reload, and that the ledger is present and intact. The release in service keeps running, and
the one that failed stays in `/srv/stabileo/tmp-<sha>`, which is the `release_dir` above. Leave
`first_use` out on a server that already has a ledger.

## The gate

In production the node starts **held**. While it is held it starts no conversion worker, purge or
other background job, and answers 503 `service_held` to everything except `GET /api/v1/health`
(which says `privacy_gate: held`) and `POST /api/v1/privacy/requests`, so a cancellation or a
withdrawal is still received. It opens only when the ledger is present, intact, current, writable by
that very process and in agreement with the database. The journal says which:

```sh
journalctl -u stabileo-backend | grep "privacy gate"
```

| Reason | What it means | What to do |
|--------|---------------|------------|
| `ledger_missing` | The file is not there | Restore the ledger from its own copy. Never create a new one over a lost one |
| `witness_missing`, `witness_unreadable` | The witness is gone or damaged | Restore it. If only the witness is lost, compare the ledger's head with the off-host copy (below) before anything else |
| `ledger_unwritable`, `witness_unwritable` | The service's sandbox or the permissions refuse the write | Run `privacy-ledger-setup.yml` without `first_use`, then restart |
| `ledger_unreadable` | The file cannot be read | Permissions, or the disk |
| `ledger_not_mounted` | `PRIVACY_LEDGER_SEPARATE_DEVICE=true` and the directory is not a mounted volume | Mount the volume |
| `ledger_tampered` | A line's signature, number or chain does not match | Restore the newest intact copy. After changing a secret: see "Changing the key" |
| `ledger_diverged` | The ledger and the witness tell different histories | Two copies were mixed. Restore a matching pair, the newest |
| `ledger_stale` | The ledger is older than its witness, or than an erasure in the database | An old copy was put back. Find the newest one |
| `restore_needed` | The database lacks steps the ledger has | A database backup was restored: next section |
| `external_check_needed` | No node used the files for over an hour, so the machine may be an old copy of itself | "When the whole machine goes back in time", below |
| `ledger_unconfigured` | No path or key | Check `.env` |

## After restoring a database backup

1. Stop the service. If it was started already nothing went out: it was held.
2. Put in place the **newest** ledger and witness, not ones restored together with the database.
3. `bin/stabileo eval 'IO.inspect StabileoPrivacy.Release.check_ledger()'` lists what the database lacks.
4. `bin/stabileo eval 'IO.inspect StabileoPrivacy.Release.reconcile_after_restore()'`. For every
   request the ledger remembers it recreates the record, with its reference, dates, decisions and
   tasks, and takes the account to where it had got by the same steps as the first time: audit rows
   redacted, conversion jobs cancelled or scrubbed, own comments deleted, each element chosen in a
   review removed again and no other. It ends by checking again and answers `{:ok, …}` only if the
   two agree. It can be run as many times as needed.
5. Read `uncertain` in the answer: those requests came back restricted and need a person.
6. Start the service and check the journal says `privacy gate: open`.
7. In the inbox, review what came back. The ledger holds no contact address, notes, evidence or
   closure, so a request that had been closed returns as executed, with its tasks open. Answer
   nobody twice: check the case file.

An erasure made by hand before this release is in the ledger only once `import_manual_erasure/2` has
recorded it. If the case file has a receipt that was never imported and the restored copy has the
account, do not erase by the receipt: `requests-procedure.md`, "An erasure made by hand earlier".

## When the whole machine goes back in time

If the ledger, the witness and the database come from the same snapshot, the three agree. What gives
it away is time: every five minutes a node writes in the witness that it is alive. If the ledger has
erasures and that mark is over an hour old, the node starts held with `external_check_needed`. It
also happens after a stop of over an hour: the way out is the same.

1. Leave the service held or stopped. It receives cancellations and withdrawals, and sends nothing.
2. Get the newest copy of the ledger and the witness kept **outside** the machine, and its head: the
   number and signature of its last line, as each start writes it in the journal
   (`ledger line 42 9f3c…`). The journal of the restored machine does not serve: it went back too.
3. Stop the service and compare:

   ```sh
   bin/stabileo eval 'StabileoPrivacy.Release.verify_external_head("42 9f3c…")'
   ```

   - It ends without an error: the ledger contains that line. Start the service.
   - `external_copy_ahead`: this machine is the old one. Put the external ledger and witness in
     place and follow "After restoring a database backup".
   - `ledger_diverged`: they tell different histories. Do not open; escalate.

**A snapshot under an hour old is not detected.** Whoever restores any snapshot runs step 3 before
starting the service, however recent it is. And without a copy outside the machine there is nothing
to compare with: that copy, made after every erasure or at least daily, is the operator's.

A volume of its own for the ledger, which the machine's snapshots do not include, with
`PRIVACY_LEDGER_SEPARATE_DEVICE=true`, reduces the case to losing that volume.

## Rolling back

A release from before this module ignores restrictions, sends conversions of restricted accounts and
does not know the requests. So:

- `rollback.yml` looks at the target before stopping anything. If the target does not know the
  ledger, it goes ahead only when there are no requests, no restricted or erased accounts and no
  erasures in the ledger. It checks again after the stop, and starts the live release if something
  arrived in between.
- The unit's drop-in, which `privacy-ledger-setup.yml` installs, refuses to start such a release over
  a ledger with erasures, however it got there: a deploy of an old commit, or by hand.

When it is refused, there is no safe way back to that release. **Recover with a compatible version**:
revert the faulty change on `main`, keeping the privacy module, and deploy it. Between two releases
that have the module, `rollback.yml` works as always. Never empty the ledger or the tables to get
past the check. If the live release cannot run its check either, the rollback stops there, with the
service as it was: deploy forward.

## When every copy is lost

Only after confirming that no copy exists anywhere:

```sh
bin/stabileo eval 'StabileoPrivacy.Release.init_ledger(accept_loss: true)'
```

It keeps aside whatever was left and starts another ledger from what the database still knows. If
the database is also a restored copy, erasures made after that backup are not in either: they have
to be recovered from the receipts and the mailbox, by hand. Record who decided it and why.

## Changing the key

Lines are signed under a key derived from `SECRET_KEY_BASE`, or under `PRIVACY_LEDGER_KEY` if it is
set. No new secret is needed. Changing either without telling the ledger holds the node with
`ledger_tampered`. To rotate:

1. Set the previous one, to be accepted for reading only: `PRIVACY_LEDGER_PREVIOUS_SECRET_KEY_BASE`
   when `SECRET_KEY_BASE` changes, `PRIVACY_LEDGER_PREVIOUS_KEY` when `PRIVACY_LEDGER_KEY` does.
2. Deploy with the new one.
3. With the service stopped: `bin/stabileo eval 'IO.inspect StabileoPrivacy.Release.resign_ledger()'`.
4. Make a new off-host copy, then remove the previous value and deploy again.

Copies of the ledger made before step 3 need the previous key to be read. Keep it, where secrets are
kept, for as long as such a copy is.

## What an operator has to validate

None of this can be checked from the code, and until it is confirmed a restore is not safe:

- both files have a copy outside the machine, kept at least as long as any database backup or
  snapshot;
- the ledger is not inside what the database's backups copy;
- the key is kept apart from the ledger and from the database;
- where backups and snapshots exist, who can restore them, and that they know this page.

## How it is tested

- `StabileoPrivacy.RestoreTest` copies a whole PostgreSQL database, erases, restores the copy and
  reconciles, including interrupted erasures, individual decisions and old copies of the ledger.
- `make test.privacy.deploy`, only on CI's runner, runs the real deploy, setup and rollback playbooks
  under systemd: a first deploy that fails without stopping the old release, the setup, the second
  deploy, a failure after the swap, the refused rollbacks and a machine two days behind. The old
  release is a stand-in that only answers health; the Nix import and Caddy are skipped.
- `make test.privacy.boot` boots the production release against a lost, unwritable, old and
  restored ledger and checks that no job ran. In CI it runs under systemd with the real unit.

## What it does not cover

- Usage events of browsers carry a random browser id and no account; they are not erased by account.
- Copies outside the database (mail, logs, downloaded files, providers' systems) are the request's
  tasks, not the ledger's.
- How long ledger entries are kept is not decided: today they are never removed. The retention of
  backups, and so of the ledger, is a decision pending for management and counsel.
