# Construction sites

## Decisions that need approval

1. **A site stands on its own.** The calculated model is an optional link (`project_id`), since a site can be followed without one. Deleting the project keeps the site.
2. **Parties instead of organizations.** A party is a side of one site: the direction, the designer, the builder, a subcontractor, the laboratory, the inspection or the owner. It may have no account behind it. An account acts for one party of a site, and can act for another kind of party on another site.
3. **Three levels.** `manager` also runs the people, `writer` loads and sends what its party may, `reader` only looks. What each party sees of the papers comes with the papers, in the next stage.
4. **A site one is not in is a 404, never a 403**, as with projects. Inside a site, what the level does not allow is a 403.
5. **The account that opened the site always manages it.** Nobody can take it out or lower its level (409 `opener_stays`), and only it closes the site. Handing a site over to another account does not exist yet.
6. **Invitations go by link, not by mail.** The answer to an invitation carries the token once, and whoever invites sends it. The server keeps the SHA-256 of the token and of the address, and a hint of the address (`a…@example.com`). A link works for the address it was made for, once, for 7 days.
7. **People see names; addresses are for managers**, and for each person their own.
8. **Closing is a soft delete.** The papers of a site may be needed long after. It answers 404 to everyone from then on, and there is no reopening yet.
9. **Deleting the account that opened a site deletes the site**, by the cascade every table follows. Other firms lose the papers they loaded there, so account deletion has to offer handing the site over before this service is turned on.
10. **Who sees a document.** A draft, only the party that loaded it. Issued with no addressee, everyone in the site. Issued to a party, both ends, whoever it was shared with, the direction and the designer. So a note from the direction to the owner does not show to the builder, and the answer to loading a document says which parties see it (`seen_by`).
11. **Nobody speaks for who can speak.** A party loads what it sends, and what it received from a party that is not in the site. An order, an order note or an answer from a party that has people in the site can only be loaded by that party. Orders come from the direction and order notes from the builder or a subcontractor.
12. **Orders, order notes and answers do not change once issued**, and take no new versions. What is wrong is voided and issued again. The rest may be corrected, and the history keeps what it said.
13. **A number is unique per kind and sender**, without case, among what is issued: two suppliers can both have a delivery note 0001-00000123.
14. **Originals are never touched.** A file is loaded once, kept as it came with its SHA-256, and belongs to one version. What a file is comes from its bytes, never from its name or from the browser.
15. **Files go through the server**, 50 MB each and 10 GB a site, and are always sent as an attachment. Where they are kept is behind `StabileoSites.Storage`. Development and tests use a folder. **Production has no storage configured**: loading a file answers 503 until the S3-compatible one of account deletion is in `main` and its adapter is written. The proxy's 2 MB limit for `/api/` also has to be raised for `/api/v1/sites/*/files`.
16. **Off until it is finished.** Runtime flag `sites_enabled` (`system_settings`, off by default). No admin page and no part of the app turns it on or calls it. With it off every route answers 403 `sites_disabled`.

## Description

The base of a construction site shared between firms: the site, its parties, who acts for them and how they are let in. Papers and drawings hang from it, each with its versions and its originals. Site records come in the next stage. Lives in `stabileo_sites`; schemas in `stabileo_repo`.

## Features

- Open, list, read, change and close a site
- Add, rename and take out parties
- List people, change their party or level, take them out, leave
- Invite by link, list pending invitations, revoke one, accept one
- Load files, read them back, throw away one that no document took
- Load documents of any kind with their versions, correct them, share them, issue, close and void them, answer them
- List documents by kind, state, party and words of the title or the number
- Read the history of a site: who did what, for which party, in order, without the documents one may not see

## Data Model

| Table | Columns that matter | Ownership |
|-------|---------------------|-----------|
| `sites` | `name` (1–200), `address` (≤ 300), `country` (two letters), `project_id` (one of the account's own), `revision`, `is_active` | `account_id`, from the session, never from input |
| `site_parties` | `name` (1–200), `role` (`direction`, `designer`, `builder`, `subcontractor`, `laboratory`, `inspection`, `owner`), `is_active` | `site_id`, from the route |
| `site_members` | `access` (`manager`, `writer`, `reader`), `is_active` | `site_id` from the route; `account_id` from the session that accepts. The foreign key `(party_id, site_id)` keeps the party in the same site |
| `site_invitations` | `access`, `email_hash`, `email_hint`, `token_hash`, `expires_at`, `accepted_at`, `is_active` | As `site_members`; `invited_by_id` from the session |
| `site_documents` | `kind`, `number`, `title`, `state` (`draft`, `issued`, `closed`, `void`), `due_on`, `issued_at`, `answers_id`, `revision` | `party_id` loaded it, from the scope; `from_party_id` and `to_party_id` are checked against the site and the rules above |
| `site_document_shares` | `document_id`, `party_id` | Composite foreign keys keep both in the same site |
| `site_document_versions` | `position`, `label`, `body` (≤ 50,000), `dated_on`, `is_current`, `replaced_at` | `document_id` from the route. Added, never edited |
| `site_files` | `name`, `format`, `bytes`, `sha256`, `position`, `stored_at` | `party_id` and `account_id` from the scope. `version_id` is set once, by the version that takes it |
| `site_events` | `position`, `action`, `subject_id`, `details` | `site_id`, `account_id` and `party_id` from the scope of the request |

Rows of a site go with it. `invited_by_id`, and the account and party of an event, are set to null when what they point to goes.

## Endpoints

Prefix `/api/v1/sites`, router `StabileoSites.Router`, bearer auth on every route, 300 requests a minute per account.

| Method | Path | Who | Success | Errors |
|--------|------|-----|---------|--------|
| `GET` | `/` | signed in; sites one is in | `200 {data: [<site>], meta}`; `meta` adds `max_sites` | 401, 403 |
| `POST` | `/` | signed in; takes `name`, `address`, `country`, `project_id` and `party: {name, role}` | `201 {data: <site in scope>}` | 401, 403, 409 `site_limit_reached`, 422 |
| `GET` | `/:id` | in the site | `200 {data: <site in scope>}` | 401, 403, 404 |
| `PUT` | `/:id` | manager; needs `revision` | `200 {data: <site in scope>}` | 401, 403, 404, 409 `site_conflict`, 422 |
| `DELETE` | `/:id` | who opened it | `200 {data: <site in scope>}` | 401, 403, 404 |
| `GET` | `/:id/events` | manager | `200 {data: [<event>], meta}` | 401, 403, 404 |
| `GET` | `/:id/parties` | in the site | `200 {data: [<party>], meta}` | 401, 403, 404 |
| `POST` | `/:id/parties` | manager | `201 {data: <party>}` | 401, 403, 404, 409 `party_limit_reached`, 422 |
| `PUT` | `/:id/parties/:party_id` | manager | `200 {data: <party>}` | 401, 403, 404, 422 |
| `DELETE` | `/:id/parties/:party_id` | manager | `200 {data: <party>}` | 401, 403, 404, 409 `party_in_use` |
| `GET` | `/:id/members` | in the site | `200 {data: [<member>], meta}` | 401, 403, 404 |
| `PUT` | `/:id/members/:member_id` | manager; `party_id`, `access` | `200 {data: <member>}` | 401, 403, 404, 409 `opener_stays`, 422 |
| `DELETE` | `/:id/members/:member_id` | manager, or the person | `200 {data: <member>}` | 401, 403, 404, 409 `opener_stays` |
| `GET` | `/:id/invitations` | manager | `200 {data: [<invitation>], meta}`, pending only | 401, 403, 404 |
| `POST` | `/:id/invitations` | manager; `email`, `party_id`, `access` | `201 {data: <invitation> + token}` | 401, 403, 404, 409 `member_limit_reached`, 422 |
| `DELETE` | `/:id/invitations/:invitation_id` | manager | `200 {data: <invitation>}` | 401, 403, 404 |
| `POST` | `/invitations/accept` | the address it was made for; `token` | `200 {data: <site in scope>}` | 401, 403 `invitation_for_another_address`, 404, 409 `invitation_used`, 410 `invitation_expired` |

| `GET` | `/:id/documents` | in the site; what one sees | `200 {data: [<document>], meta}`; filters `kind` and `state` (several with commas), `party_id`, `search` | 401, 403, 404 |
| `POST` | `/:id/documents` | writer; `kind`, `title`, `number`, `due_on`, `from_party_id`, `to_party_id`, `answers_id`, `shared_with`, `version` | `201 {data: <full document>}`, a draft | 401, 403, 404, 422 |
| `GET` | `/:id/documents/:document_id` | who sees it | `200 {data: <full document>}` | 401, 403, 404 |
| `PUT` | `/:id/documents/:document_id` | writer of the party that loaded it; needs `revision` | `200 {data: <full document>}` | 401, 403, 404, 409 `document_conflict`, 409 `document_locked`, 422 |
| `POST` | `/:id/documents/:document_id/versions` | writer of the party that loaded it or sends it; `label`, `body`, `dated_on`, `file_ids` (≤ 20) | `201 {data: <full document>}` | 401, 403, 404, 409 `document_locked`, 422 |
| `POST` | `/:id/documents/:document_id/issue` | writer of the party that loaded it | `200 {data: <full document>}` | 401, 403, 404, 409 `document_state`, 409 `document_empty`, 422 |
| `POST` | `/:id/documents/:document_id/close`, `/void` | writer of the party that loaded it or sends it | `200 {data: <full document>}` | 401, 403, 404, 409 `document_state` |
| `POST` | `/:id/files?name=` | writer; the body is the file, as `application/octet-stream` | `201 {data: <file>}` | 401, 403, 404, 409 `site_storage_full`, 413 `file_too_large`, 415 `unsupported_format`, 422, 503 `storage_unavailable` |
| `GET` | `/:id/files/:file_id/content` | who sees its document, or who loaded it while no document has it | `200`, the original | 401, 403, 404, 503 |
| `DELETE` | `/:id/files/:file_id` | who loaded it, while no document has it | `200 {data: <file>}` | 401, 403, 404, 503 |

- `<site in scope>` adds the caller's `party`, `access`, `member_id`, `can_manage` and `can_close`.
- Lists take `limit`, `offset`, `sort_by` and `sort_dir`; the list of sites also `search`, over the name and the address.
- 404 covers an unknown or malformed id, a site one is not in, a closed site, a row of another site, and a link that was revoked or never existed.
- Opening one's own link again answers the site, not an error.

## Permissions

None in the admin sense. `StabileoSites.Access.scope/2` is the only way into a site: it answers the account's party and level, or `:not_found`. Everything the next stages add starts from it. `Access.documents/1` is the only query that reads documents; files, search and the history go through it. `Access.seen_by?/2` is the same rule over one document, and a test holds the two together for every role and every way a paper can travel.

## Concurrency Invariants and Idempotency

In `specs/backend.md`. Limits: 50 open sites per account, 200 parties and 500 people per site; pending invitations count as people.

## Non-functional Requirements

- Every list is paginated by the server.
- A request reads the scope in one query by primary key and by the partial index on `(site_id, account_id)`.
- Neither the token nor the whole address of an invitation is stored, logged or shown again.

## Dependencies

| Dependency | Purpose |
|------------|---------|
| `stabileo_auth` | `Authenticate` |
| `stabileo_repo` | Schemas, `Listing`, `Features` |

## Demo Data

None while the service is off.

## Test Scenarios

| Scenario | Expected Result |
|----------|-----------------|
| Open a site | The site, its first party, its manager and the first event are written; any error writes none |
| Link a project of another account | 422 on `project_id` |
| Any route from an account that is not in the site | 404 |
| A party, a person or an invitation of one site through another | 404, and nothing changes |
| `writer` or `reader` on a manager's route | 403 |
| Lower or take out who opened the site | 409 `opener_stays` |
| Accept with another address, late, revoked, twice | 403, 410, 404, the same place |
| Accept again after being taken out | 409 `invitation_used` |
| Eight accepts of one link at once | One member |
| Two managers taking each other out at once | One stays |
| Two saves from one revision | One wins; the other is 409 `site_conflict` |
| Each role against each document, by the list, the search, the document, its file and the history | What is written by hand in `who_sees_what_test.exs` |
| Any of it from another site, by its address or through the other site | 404 |
| A new version | The one before stays as it was, marked as replaced |
| Eight versions at once | Eight kept, one in force |
| One file wanted by six documents at once | One has it |
| A 10 MB drawing through the endpoint | Arrives whole, same SHA-256 |
| A file that is not what its name says | 415 |
| The flag off | 403 `sites_disabled` |
