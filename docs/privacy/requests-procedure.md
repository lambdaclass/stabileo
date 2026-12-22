# Handling a privacy or contract request

For whoever answers `contact@stabileo.com`. It works today, before or after the privacy-requests change is deployed: before it, steps 4 to 7 are done by an operator with database access using the diagnostic and the release tasks named below; after it, the admin site's Privacy requests page does them.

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
- On the admin site: Privacy requests → Register a request received by mail, with the kind, the original time, the reply address, and the account email exactly as registered (or its UUID) when it is known. Before the deploy, write the same facts in the restricted case file.
- Keep the original message with its headers in the mailbox. Do not copy it into the repository, issues, chats or tickets.

## 2. Acknowledge receipt (the same day)

Answer from `contact@stabileo.com`, in the requester's language, with the reference. Do not say whether an account exists. Use the templates below.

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
- `conversion_jobs_*_completed` or `executing`: a send to an advertising platform already happened or is happening; it becomes an external task.

## 5. Stop optional uses

Restrict the request on the admin site (or, before the deploy, disable the account and force logout from the users page). Restriction disables the account, revokes sessions, records the optional consents as withdrawn and cancels waiting advertising conversions. Note it: a teacher's open exams stop being visible to students.

## 6. Execute

On the admin site: Execute, typing the reference. One transaction: what is shared with other people is kept for review; the rest is deleted or redacted. Before the deploy there is no safe manual equivalent: do not run hand-written `DELETE`s; restrict, keep the clock, and execute right after the deploy.

## 7. External tasks and review

Each task has a system and an action. Close it only with evidence (what was checked, when, the answer). Never send the person's data to a provider that did not receive it.

| System | What to do |
|--------|------------|
| Meta, TikTok, X | A completed or executing conversion means hashed identifiers were sent. Use each platform's data deletion or support channel where one exists; record the answer or that none exists. |
| Google (GTM, Analytics, Ads) | Only if the person accepted advertising cookies in a browser; the server has no record of browser sends. Note what can and cannot be done. |
| Research copies | Find and delete any downloaded copy of the person's projects (admin downloads are in the audit log). |
| Mailbox | Keep only what the request needs; delete other messages of the person when they are not needed. |
| Backups | Confirm how long backups live. After any restore, run `bin/stabileo eval 'StabileoPrivacy.Release.reapply_erasures()'` before reopening the service. |
| Server logs | Caddy and journald keep IP addresses; record their real retention. |
| Review | Ask the course or institution before deciding on other students' attempts; record the decision and its reason. |

## 8. Answer and close

Write the closing answer only from what the request page and the tasks show. Send it, then record "Answer or receipt sent on". Close the request when every task is done or not applicable. The contact address and notes are purged 30 days after closure; the reference, dates, kind and results stay as the record.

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
