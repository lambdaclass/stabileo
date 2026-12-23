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
  Reconciling restricts the account and leaves the request for a person to decide, marked in the
  inbox.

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

An erasure made by hand with `scripts/privacy/manual-erasure.sql` is in the ledger only once
`import_manual_erasure/2` has recorded it. Until then, whoever restores goes through the receipts in
the case file first (`requests-procedure.md`, step 6).

## The case the server cannot see

If the **whole machine** goes back in time, with the ledger, the witness and the database in the
same snapshot, the three agree and the gate opens. Nothing inside the machine can tell. Two things
do, and both are the operator's:

- a copy of the ledger and the witness outside the machine, made after every erasure or at least
  daily;
- the head, which each start writes in the journal (`ledger line 42 9f3c…`). After restoring a
  snapshot, compare it with the head of the off-host copy before opening the site. If the copy is
  ahead, put it in place and follow the previous section.

A volume of its own for the ledger, which the machine's snapshots do not include, with
`PRIVACY_LEDGER_SEPARATE_DEVICE=true`, reduces the case to losing that volume.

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
- `make test.privacy.boot` boots the production release against a lost, unwritable, old and
  restored ledger and checks that no job ran. In CI it runs under systemd with the real unit.

## What it does not cover

- Usage events of browsers carry a random browser id and no account; they are not erased by account.
- Copies outside the database (mail, logs, downloaded files, providers' systems) are the request's
  tasks, not the ledger's.
- How long ledger entries are kept is not decided: today they are never removed. The retention of
  backups, and so of the ledger, is a decision pending for management and counsel.
