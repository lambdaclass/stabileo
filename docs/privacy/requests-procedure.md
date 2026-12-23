# Handling a privacy or contract request

> **The urgent erasure by hand is suspended.** `scripts/privacy/manual-erasure.sql` was rewritten after an audit found that its earlier versions could race with a student starting an exam or a worker taking a job, and could print a hash for a rehearsal. Do not run any version on real data until the rewritten one has been reviewed again and an operator is authorized by name. `scripts/privacy/erasure-diagnostic.sql`, which only reads, may be used.

For whoever answers `contact@stabileo.com`. It works today, before or after the privacy-requests change is deployed: before it, steps 4 to 7 are done by an operator with database access, with the read-only diagnostic; after it, the admin site's Privacy requests page does them.

Nothing in this procedure is a legal opinion. Where a step depends on which law applies, it says so; ask legal counsel when it is not clear (`docs/privacy/README.md`, Open points).

## Deadlines are counted from the first message

| Clock | From | Length | Source |
|-------|------|--------|--------|
| Erasure, rectification (Argentina) | First message received, including one that went to spam | 5 business days to carry out a due erasure; notify those the data was transferred to within the 5th business day after doing it | Ley 25.326, art. 16 |
| Access (Argentina) | Receipt of a reliable request (intimación fehaciente) | 10 calendar days | Ley 25.326, art. 14 |
| Any right under the GDPR, when it applies | Receipt of the request | Without undue delay, at most one month; extendable by two months for complexity or number, telling the person why within the first month | GDPR, art. 12(3) |
| Service cancellation or withdrawal (Argentina, consumer) | The request | Identification code within 24 hours by the same channel (the form gives it at once); written record of a cancellation within 72 hours | Disposición 954/2025, art. 5; Ley 24.240, art. 10 ter |
| Withdrawal (Italy, consumer, online contract) | The declaration | Acknowledgment on a durable medium without undue delay, with its content, date and time | Codice del consumo, art. 54-bis |

The clocks run independently: the GDPR month does not extend the Argentine five days. A duplicate message, a reminder or a verification step never restarts a clock. Business days in the admin site skip weekends and fixed-date Argentine holidays only; check movable holidays and bridge days by hand.

## 1. Register it (the same day)

- Look in the inbox, spam and quarantine. Keep the first message's date and time as the reception time.
- One request per person and subject: later messages are added to the same request, not new ones.
- On the admin site: Privacy requests → Register a request received by mail, with the kind, the original time, the reply address, and the account email exactly as registered (or its UUID) when it is known. The reply address may be a representative's; the account address names whose data it is. An id and an address that name different accounts are refused: resolve it before registering. If the account turns up later, link it from the request. Before the deploy, write the same facts in the restricted case file.
- Keep the original message with its headers in the mailbox. Do not copy it into the repository, issues, chats or tickets.

## 2. Acknowledge receipt (the same day)

Answer from `contact@stabileo.com`, in the requester's language, with the reference. Do not say whether an account exists. Use the templates below. For a cancellation or a withdrawal, the acknowledgement carries what the person sent, with the date and time (the public form's receipt has the same content), and is due within 24 hours. Record it on the request as "Acknowledgement sent", with the time it left and the channel: the admin site shows it late until then.

## 3. Verify only as much as needed

- If the request comes from the address registered on the account and the headers pass SPF and DKIM, that is usually enough: method "Reply from the account address".
- If there is reasonable doubt (another address, odd headers, a request for someone else), write to the registered address and ask the person to confirm from it. Do not ask for identity documents by default.
- Record the method and a short note. A verification never restarts a deadline.
- A request that cannot be verified is not executed; answer why, and how to proceed.

## 4. Inventory before touching anything

Before the deploy, with read-only access:

```sh
psql "$DATABASE_URL" -X -v account_id=<uuid> -f scripts/privacy/erasure-diagnostic.sql
```

(or `-v email=<address exactly as registered>`; the account id is preferred when statements may be logged). It prints counts only. After the deploy, use Impact on the request.

Read the result:

- `accounts_matched` 0: no account. Still check `review_*` rows (comments or forms with that address) and the mailbox. Do not erase anything by similarity, Gmail aliases or names.
- `accounts_matched` 2: the id and the address name different accounts. Stop and resolve by hand.
- `blocker_*` or an admin account: remove the admin access first, by a different admin.
- `review_*` rows: data that also belongs to other people; they are not deleted by the address alone.
- `conversion_jobs_<platform>_completed`: the platform accepted the account's hashed identifiers; it becomes a notification task. `executing`: a send is in flight and may or may not reach the platform; the request settles it once the worker finishes.
- `conversion_jobs_mixed`: jobs that also carry other accounts; only this account's events are removed.
- `review_conversion_jobs_conflict`: an event matched only by the email hash, or by it while naming another account. An address can belong to two accounts at different times, so it waits for a decision and is never treated as this person's by the address alone.

## 5. Stop optional uses

Restrict the request on the admin site (or, before the deploy, disable the account and force logout from the users page). Restriction disables the account, revokes sessions, records the optional consents as withdrawn and cancels waiting advertising conversions; every conversion worker also refuses to send anything about a restricted account. Students who already started one of a teacher's open exams can finish it; nobody can start a new one.

## 6. Execute

On the admin site: Execute, typing the reference. One transaction: what is shared with other people is kept, each reason under its own review; the rest is deleted or redacted. Other people's exam submissions are never deleted with an account: the account can only be pseudonymized, and the database itself refuses the delete.

### Before the deploy, for an urgent erasure

Suspended until reviewed again (see the top of this page). Once authorized, it is this, and never hand-written `DELETE`s:

1. From the admin site, disable the account and force its logout. Check that nobody else already acted on the request.
2. Rehearse. It runs in a read-only transaction, prints counts and blockers, and prints no hash:

   ```sh
   psql "$DATABASE_URL" -X -v account_id=<uuid> -v label=<reference> -v received_at=<first message, e.g. 2026-12-01T10:30:00Z> -f scripts/privacy/manual-erasure.sql
   ```

3. Maintenance window. The version in production has no account lock, so nothing may write meanwhile: `systemctl stop stabileo-backend`, wait until `systemctl is-active stabileo-backend` says `inactive`, and disconnect every other client (consoles, `iex`, reports). The script counts the other sessions on the database and refuses if there is one. Stopping lets a send that already started finish; if one was cut, its job stays `executing` and the script refuses: start the backend, let the job settle, and stop it again.
4. Erase: the same command plus `-v confirm=<the same uuid>`, with its output kept in the case file (`| tee`). It exits 0 and prints `COMMITTED.` and one `manual-erasure-receipt:` line only after the COMMIT. Any other exit code changed nothing, except `UNCERTAIN` or a dropped connection: run the same command again, which prints the same receipt if it had committed.
5. Start the backend.

It refuses, with exit code 3 and nothing changed, when the account is enabled or has open sessions, an admin allowlist entry, other people's exam attempts, the account's attempts on other exams, comments or research forms that only share the address, a conversion whose identifiers contradict each other or that only shares the address, or a send in flight. Those need the release, or a decision with counsel.

**Until it is imported, the receipt is the only memory of the erasure outside the database.** Keep, in the restricted case file, a list with each receipt, its account id and its command. Whoever restores a copy of the database checks that list before starting the service, and runs step 4 again for each one: on a copy from before the erasure it erases again; on a later one it only prints the receipt.

After the release, `bin/stabileo eval 'StabileoPrivacy.Release.import_manual_erasure("<reference>", "<account_hash of the receipt>")'` opens the request with its original reception and deadlines and records it in the ledger. It reads the evidence the erasure committed in the database and refuses a rehearsal, an account that exists, another reference or impossible dates. After a failure, run it again.

## 7. External tasks and reviews

Each task is one obligation to check, with a system and an action. `verify` means: find out whether the person's data is there, and act if it is. `notify` appears only where Stabileo knows a provider accepted the person's data. Close a task as done with a kind of evidence (provider's confirmation, checked in the system, records reviewed, message sent) or as not applicable with its reason (system not used, no data found, outside the request), always with a note of what was checked, when and the answer. Never send the person's data to a provider that did not receive it. A platform's task cannot be closed while a send that was under way has no outcome, and if the outcome changes the task the page asks to open it again.

In a review of data that only shares the address, choose each element that is proved to be this person's. Whatever is not chosen stays, including what arrives meanwhile. A comment sent from another account belongs to that account and is not offered.

| System | What to do |
|--------|------------|
| Meta, TikTok, X | `notify`: a conversion was accepted; use the platform's deletion or support channel where one exists and record the answer or that none exists. `verify`: Oban may have pruned older jobs; check the sign-up source and the platform's tools before closing as not applicable. |
| Conversions being sent | Jobs that were executing when the request ran. The daily retention settles them: `accepted` turns the platform's task into a notification, `not_sent` needs nothing. |
| Google (GTM, Analytics, Ads) | Only if the person accepted advertising cookies in a browser; the server has no record of browser sends. Note what can and cannot be done. |
| AI provider | Whether the person used the assistant, and what the provider in production keeps. |
| Research copies | Find and delete any downloaded copy of the person's projects (admin downloads are in the audit log). |
| Mailbox | Keep only what the request needs; delete other messages of the person when they are not needed. |
| Backups | Confirm how long backups live and that the erasure ledger is kept apart from them (`docs/privacy/restore.md`). |
| Server logs | Caddy and journald keep IP addresses; record their real retention. |
| One review per reason | Decide each with its own basis, after asking the course or institution where other people's work is involved. A decision never closes another review. |

A verified erasure with no account behind it: link the account if it turns up; otherwise "Investigate without an account" opens one task per system above, and the request closes as `no_account` once each is checked and the answer is recorded.

## 8. Answer and close

Write the closing answer only from what the request page and the tasks show. Send it, then record "Answer sent" with the time it left and the channel. The time cannot be in the future nor before the request arrived, and an answer sent before the erasure finished does not close it: send and record another one. A request closes only with a typed outcome and the answer recorded; an erasure also needs every task closed, and once restricted it can only close as done. After closure nothing can be added to a request. The contact address, notes and every free text are purged 30 days after closure; the reference, dates, kind, outcome and typed reasons stay as the record.

## Templates

Replace every bracket and delete lines that do not apply. Never claim more than the evidence shows: do not say an account was deleted if none was found, and do not promise deletion at Google, on other devices or at third parties without their confirmation.

### Italian — acknowledgment

> Oggetto: La Sua richiesta del [data] — riferimento [codice]
>
> Gentile [nome],
>
> Le confermiamo di aver ricevuto la Sua comunicazione del [data]. Abbiamo registrato la Sua richiesta di [cancellazione / accesso / opposizione] con il riferimento [codice].
>
> Stiamo verificando quali dati siano trattati da Stabileo e a quali eventuali destinatari siano stati comunicati. Le daremo riscontro per iscritto sulle operazioni effettuate, sulle eventuali comunicazioni ai destinatari e, qualora alcuni dati debbano essere conservati, sui motivi, sulla base giuridica e sui tempi di conservazione.
>
> Cordiali saluti,
> Stabileo SAS

### Italian — verification, only if there is reasonable doubt

> Per proteggere i Suoi dati, Le chiediamo di confermare la richiesta rispondendo a questo messaggio dall’indirizzo associato all’account. Non occorre inviare documenti di identità.

### Italian — closing, total or partial

> Oggetto: Esito della richiesta [codice]
>
> Gentile [nome],
>
> in merito alla Sua richiesta del [data], Le comunichiamo l’esito delle verifiche e delle operazioni effettuate.
>
> - In data [data] abbiamo [operazioni effettivamente concluse, categorie e sistemi interessati].
> - Per quanto riguarda la Sua opposizione, [usi cessati e data].
> - Per i destinatari dei dati, [destinatari accertati, comunicazioni effettuate e date, eventuali riscontri ancora attesi].
> - [Eventuali dati residui, motivo specifico, base giuridica, limitazioni di accesso e data di cancellazione o criterio applicabile, comprese le copie di sicurezza.]
> - [Eventuali attività ancora in corso e data del prossimo aggiornamento.]
>
> [In caso di diniego anche parziale, i motivi.] Può proporre reclamo all’autorità di controllo competente e adire le vie giudiziarie. Per chiarimenti può scriverci a contact@stabileo.com indicando il riferimento [codice].
>
> Cordiali saluti,
> Stabileo SAS

### Spanish — acuse de recibo

> Asunto: Tu pedido del [fecha] — código [código]
>
> Hola [nombre]:
>
> Recibimos tu mensaje del [fecha] y registramos tu pedido de [supresión / acceso / oposición / baja / arrepentimiento] con el código [código]. Estamos revisando qué datos trata Stabileo y a quién se comunicaron. Te escribimos con lo que hagamos y, si algo tuviera que conservarse, con el motivo, la base legal y hasta cuándo.
>
> Stabileo SAS

### English — acknowledgment

> Subject: Your request of [date] — reference [code]
>
> Dear [name],
>
> We received your message of [date] and registered your [erasure / access / objection] request under reference [code]. We are checking what data Stabileo processes and to whom it was disclosed, and will write to you with what we did and, if anything has to be kept, why, on which legal basis and until when.
>
> Stabileo SAS
