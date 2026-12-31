# Restoring a backup without bringing erased people back

A backup taken before an erasure holds the erased account, its projects, its comments, its
conversion jobs and the audit rows that named it, and no trace of the request. Restoring it would
undo the erasure. What prevents that is a record kept in private storage outside the machine, and a
node that does not work until it has compared the two.

## The ledger and the register

| Where | Holds |
|-------|-------|
| **Ledger**, table `privacy_ledger_entries` | One signed line per step, numbered and chained to the one before, written in the same transaction as the step |
| **Register**, a private bucket with the S3 interface (Cloudflare R2), one per environment | A copy of each line, `entries/<number>`, that cannot be replaced or deleted, and `head`: a token this database issued, renewed every five minutes |

A line has the request's reference, the SHA-256 of the account id, the stage (`restricted`,
`separable` while reviews are pending, `final` once the account is deleted or pseudonymized), the
outcome, the dates and each review decision with the internal ids it erased. No email, name or free
text, and the object names are only numbers.

An erasure goes in this order:

1. one transaction records the order and the line that announces it, the **intent**;
2. the intent is published. **Without an answer from the register nothing is erased**: the request
   stays restricted and ordered, and the person is told it is not finished;
3. another transaction erases and writes the **confirmation**, which is published next.

If the process dies or the storage does not answer, the node looks again every minute, later every
quarter of an hour, and finishes the order in the name of whoever gave it. A write whose answer was
lost is repeated: the object is there with the same content, or it is not. An execution that fails
for a reason of its own (another review appeared, the account became an administrator's) is withdrawn
and left to a person. A review decision taken while the register is down is not kept: it has to be
taken again.

A restriction is different. It protects the person, so it is applied even when the register does not
answer, and published later.

## Setting it up, once per environment

Nothing here is done by a deploy, because a deploy cannot tell a new environment from one whose
database was restored.

1. **Storage.** A bucket for this environment alone, private, without a public address or a custom
   domain, with an indefinite **bucket lock rule for the prefix `entries/`**. `head` and `probe` stay
   outside the rule: they are rewritten.
2. **Credentials.** Two tokens limited to that bucket: *Object Read & Write* for the service and
   *Object Read only* for whoever recovers a copy. No administrator token on the server: it could
   remove the rule.
3. **Key.** `openssl rand -base64 48`, a secret of its own (`PRIVACY_REGISTER_KEY`). Keep a second
   copy where the company keeps its secrets, away from the backups and from the bucket. Without it
   neither the ledger nor the register can be read.
4. **Settings** of the GitHub environment: `docs/DEPLOY.md`, "Settings". A deploy without them stops
   at its first step.
5. **Deploy.** It stops again, before touching anything, and leaves the release in
   `/srv/stabileo/tmp-<sha>`. As root:

   ```sh
   cd infra/ansible
   ansible-playbook -i inventory.yml -u root privacy-register-setup.yml -e first_use=true -e release_dir=/srv/stabileo/tmp-<sha>
   ```

   It prepares the unit (a drop-in: the note below survives a restart, and a release that does not
   know the register is refused), proves with the service's own credentials that an entry can be
   written and neither replaced nor deleted, and creates the register. It does not restart anything.
6. **Deploy again.** Its preflight proves the same, compares, and goes on.

On a server whose environment already has a register, leave `first_use` out. For a machine that is
new in an environment with history, see "After restoring a database backup".

## The gate

In production the node starts **held**. While it is held it starts no conversion worker, purge or
other background job, writes nothing to the register, and answers 503 `service_held` to everything
except `GET /api/v1/health` (which says `privacy_gate: held`) and `POST /api/v1/privacy/requests`, so
a cancellation or a withdrawal is still received. It asks again every minute and opens on its own
when the reason goes away. The journal says which:

```sh
journalctl -u stabileo-backend | grep "privacy gate"
```

| Reason | What it means | What to do |
|--------|---------------|------------|
| `register_unconfigured` | A setting is missing | `.env`, "Settings" in `docs/DEPLOY.md` |
| `register_uninitialized` | The bucket is empty | A new environment: "Setting it up". Otherwise the wrong bucket or a lost register: "When the register is lost" |
| `unreachable` | The storage does not answer, or rejects the credentials or the bucket's name | Nothing, if it is an outage: it opens when it ends. The log has the storage's code |
| `refused` | The credentials may not read this bucket | The token's permissions |
| `register_incomplete` | An entry or the head is missing | Look for what deleted it; the lock rule should have refused it. Then "When the register is lost" |
| `register_foreign` | Something in the bucket was not written by this environment with a known key | Bucket, `DEPLOY_ENV` and keys. After changing the key: "Keys and credentials" |
| `register_tampered`, `ledger_tampered` | A line's signature, number or chain does not match, outside or in the database | Escalate. Nothing is repaired by hand |
| `register_conflict` | The same number says different things in each: two copies of the database worked at once | Escalate: decide which one is the real one before anything else |
| `restore_needed` | The database lacks steps the register has | A backup was restored: next section |
| `restored_copy` | A later state of this database wrote to the register, or was in service on this machine since it started. Nothing to repeat, but it is an old copy | Next section, from step 3 |

**An ordinary restart does not depend on the storage.** An open node leaves a signed note in the
memory of the machine (`/run/stabileo-backend/privacy-continuity`) with the boot it belongs to, the
point the database had reached and the lines not published yet. If the register does not answer, is
incomplete or is another one, a node that finds its own note opens, says so at `critical`, and keeps
serving. Erasures wait. A machine that started again has lost the note, and one restored from an
image never had it: with the storage down both stay held. That is on purpose. Nothing inside the
machine can tell a restart after a power cut from a restored image, and there is no command to say
"trust me".

## After restoring a database backup

**Before starting it, isolate it**: no public traffic, no way out to the advertising platforms or
the mail, and the original stopped for good. The gate holds the jobs and the routes, but the control
that allows the machine back into service has to live outside what was restored. Two machines with the
same database must never run at once.

The dump itself is loaded as in `docs/DEPLOY.md`, "Restoring", up to but not including the start of the
service. These steps run from `/srv/stabileo/live`, or from `/srv/stabileo/tmp-<sha>` on a new host.

1. Leave the service held or stopped. Every step can be run with the read-only credentials, given in
   the environment instead of the service's, except step 5.
2. `bin/stabileo eval 'StabileoPrivacy.Release.plan_restore()'` says how many lines the database
   lacks and what they do, writing nothing. If the backup is from before this version, run
   `StabileoRepo.Release.migrate()` first.
3. `bin/stabileo eval 'StabileoPrivacy.Release.reconcile_after_restore()'`. For every request the
   register remembers it recreates the record, with its reference, dates, decisions and tasks, and
   takes the account to where it had got by the same steps as the first time: audit rows redacted,
   conversion jobs cancelled or scrubbed, own comments deleted, each element chosen in a review
   removed again and no other. It can be run as many times as needed. **An empty, incomplete or
   unreadable register stops it**: it is never taken as "nothing to repeat".
4. **Compare the cases.** What arrived after the backup and had not become a step (a request by mail
   or by the form, a verification) is only in the mailbox and in the case file. Go through them from
   the last moment this copy was in use, and register again what is missing with its original
   reception time. Read `uncertain` in the answer of step 3: those erasures were announced and never
   confirmed. They came back restricted and need a person.
5. With the service's credentials, say from when the cases were compared:

   ```sh
   bin/stabileo eval 'StabileoPrivacy.Release.reopen_after_restore(cases_reviewed_since: "2027-01-05T09:00:00Z")'
   ```

   A time later than the last use of this copy is refused, with the one it has to reach. It gives the
   register a head of its own, which is what tells this database from the one it replaced.
6. Start the service, check the journal says `privacy gate: open`, and open the traffic.
7. In the inbox, review what came back. The ledger holds no contact address, notes, evidence or
   closure, so a request that had been closed returns as executed, with its tasks open. Answer
   nobody twice: check the case file.

Restoring the same backup again later is the same again: it lacks the head written in step 5.

The database that was replaced stays as `stabileo_before_restore`. If it can still be read, it has the
requests and restrictions of the time in between: compare it in step 4, and drop it once the restored one
is checked. It is one more copy of people who were erased.

An erasure made by hand before this release is in the ledger only once `import_manual_erasure/2` has
recorded it. If the case file has a receipt that was never imported and the restored copy has the
account, do not erase by the receipt: `requests-procedure.md`, "An erasure made by hand earlier".

### What is lost if the database goes while the storage is down

Erasures cannot be: without the register nothing is erased. Restrictions and requests can. On the
same machine, without having restarted, step 3 takes them from the note. On another machine they are
only in the case file and in the mailbox, which is why step 4 is not optional and why **a request is
written in the case file the day it arrives**, whatever the page says.

### The limit

A copy is told from the original by the head, which changes every five minutes, and by the lines,
which are published at once. A copy younger than the last head, with no step since, is taken for the
original. It lacks no erasure or restriction, and may lack the other data of those minutes. If the
original is still running, the first to renew the head closes the other.

## When the register is lost

Only if the bucket is gone or damaged, and **only with the database that was in service**, never with
a restored one: what a lost register knew beyond this database is gone for good. With an empty bucket,
prepared as in "Setting it up":

```sh
bin/stabileo eval 'StabileoPrivacy.Release.rebuild_register(current_database: true)'
```

It writes the whole ledger again and can be repeated if it is cut half way. It refuses a bucket with
another register. It is also how to change buckets. If the database is a restored copy too, the
erasures made after that backup are in neither: they have to be recovered from the case file, the
receipts and the mailbox, by hand. Record who decided it and why.

## Keys and credentials

- **To change the key**: the new one in `PRIVACY_REGISTER_KEY`, the old one added to
  `PRIVACY_REGISTER_PREVIOUS_KEYS` (separated by commas), and deploy. Written entries cannot be signed
  again, so an old key stays in that list for as long as an entry it signed exists. If a key leaks,
  change it: whoever has it could write believable lines, but only with the credentials too.
- **To change the credentials**: new token, change the two secrets, deploy, then revoke the old one.
- `SECRET_KEY_BASE` has nothing to do with it.

## Rolling back

A release from before this module ignores restrictions, sends conversions of restricted accounts and
does not know the requests. So:

- a deploy leaves a mark on the server, `/srv/stabileo/privacy-register-in-use`, and with it the unit
  refuses to start such a release, however it got there;
- `rollback.yml` asks the release in service before stopping anything. If the target does not know the
  register, it goes ahead only when there are no requests, no restricted or erased accounts and nothing
  in the ledger. It checks again after the stop, removes the mark only then, and starts the live
  release if something arrived in between.

When it is refused, there is no safe way back to that release. **Recover with a compatible version**:
revert the faulty change on `main`, keeping the privacy module, and deploy it. Between two releases
that have the module, `rollback.yml` works as always. Never empty the ledger or the tables to get past
the check.

Undoing the migrations (`rollback_db`) with nothing recorded is allowed, and leaves a database that
lost its ledger: the next deploy stops with `restore_needed`, and it is reconciled and reopened as
above from `/srv/stabileo/tmp-<sha>`.

## Who finds out

The register is `failing` when it has not answered for a quarter of an hour, when a line waits for it
that long, or when the daily comparison of the whole register finds something wrong. Then:

- the journal says it at `critical`;
- `/api/v1/health` says `privacy_register: warn`, still with 200, because the service works;
- the inbox shows it, and each request that waits;
- the hourly `production-health.yml` fails and opens its issue, which names the check and nothing else.

The daily comparison reads the list of the bucket, so an entry deleted outside is noticed within a day
even if nobody restores anything.

## What is not decided or not verified

- **How long entries are kept.** They have to outlive every recoverable copy of the database. Today
  none expires, and neither does the lock. The daily dumps are kept 30 days (`docs/DEPLOY.md`, "Database
  dumps"), so that is the least; machine snapshots, if any, may last longer. An expiry needs a decision of
  management and counsel; removing old entries is not implemented.
- **The provider.** The lock, the permissions of both tokens and the answer to a repeated write are
  proved against the real bucket by the preflight and by `init_register`, never assumed: until they
  have run there, they are only what the documentation says.
- **Snapshots of the machine**: whether any exist, for how long, who can restore them, and what isolates
  the restored machine. Until that is confirmed, nobody restores without the person in charge of this page.

## How it is tested

- `StabileoPrivacy.RegisterTest` and `RestoreTest` copy whole PostgreSQL databases, erase, restore and
  reconcile, against a store in memory that fails on request: cut before and after a commit, answers
  lost after the write, duplicates, a register that is empty, incomplete, foreign or altered.
- `StabileoPrivacy.S3Test` checks the client against the signatures AWS publishes and against
  `scripts/privacy/fake_s3.py`, a bucket on this machine that verifies them with another implementation.
- `make test.privacy.boot` boots the production release against that bucket and checks that no job ran
  while held. In CI it runs under systemd with the real unit.
- `make test.privacy.deploy`, only on CI's runner, runs the real deploy, setup and rollback playbooks.
  The old release is a stand-in that only answers health; the Nix import and Caddy are skipped.
- `make e2e.privacy.integrated` drives a browser with the storage going down in the middle.

## What it does not cover

- Usage events of browsers carry a random browser id and no account; they are not erased by account.
- Copies outside the database (mail, logs, downloaded files, providers' systems) are the request's
  tasks, not the register's.
