# Projects

## Description

Cloud copies of the projects users already save to disk: the same `.ded` document, stored gzipped per account, so a project opens from any computer with the account. The app (`lib/store/cloud-projects.svelte.ts`) gzips and base64-encodes the document; the backend checks it and stores the gzip. The backend never reads a project's structure, and the admin site sees metadata only, except a project whose owner allows research, which an admin can download.

## Features

- Save the open project, update it, or save it as a new one
- List, open, rename and delete the account's own projects; deleting keeps the row inactive and drops its content, name (set to `deleted`), figures and app version
- Every save names the `revision` it was read at; a save from an older revision is refused (409 `project_conflict`), so a stale tab never overwrites a newer save
- A per-account limit of active projects, `cloud_projects_limit` in `system_settings` (1 to 100, 1 when unset), set from the admin site's Settings; lowering it deletes nothing. The app offers to replace a saved project with the open one at the limit; a compressed upload of at most 5 MB that inflates to at most 50 MB
- Admin listing of every account's projects, metadata only, with whether the owner allows research use
- Everything behind the runtime flag `cloud_projects_enabled`, off by default

## Data Model

| Table | Columns that matter | Ownership |
|-------|---------------------|-----------|
| `projects` | `name` (1–200), `app_mode` (`basic`, `pro`), `content` (gzip), `content_bytes` (uncompressed size), `node_count`, `element_count`, `app_version`, `is_active` (soft delete; `content` is cleared), `revision` (starts at 1, +1 per save) | `account_id`, set from the session, never from input; an account reads and writes only its own rows |

## Endpoints

Product: `/api/v1/projects`, behind `StabileoAuth.Plugs.Authenticate` (product tokens).

| Method | Path | Permission | Success | Errors |
|--------|------|------------|---------|--------|
| `GET` | `/` | owner | `200 {data, meta}`; `meta` adds `used` (active projects, whatever the search), `max_projects`, `max_compressed_bytes`, `max_bytes` | 401, 403 `cloud_projects_disabled` |
| `POST` | `/` | owner | `201 {data}` (metadata) | 401, 403, 409 `project_limit_reached`, 422 |
| `GET` | `/:id` | owner | `200 {data}` with `content` (gzip, base64) | 401, 403, 404 |
| `PUT` | `/:id` | owner | `200 {data}` with the new `revision`; `revision` plus `name`, `content` or both | 401, 403, 404, 409 `project_conflict`, 422 (`revision` missing or not an integer, …) |
| `DELETE` | `/:id` | owner | `200 {data}`; sets `is_active` false and clears `content` | 401, 403, 404 |

Admin: `/api/v1/admin/projects`, behind `StabileoAuth.Plugs.Authenticate, app: "admin"`.

| Method | Path | Permission | Success | Errors |
|--------|------|------------|---------|--------|
| `GET` | `/` | admin | `200 {data, meta}`: metadata, `owner`, `research_consent`; never `content`. `research=true` keeps the projects whose owner's latest research decision is a yes | 401 |
| `GET` | `/:id/content` | admin | `200 {data}` with `id`, `app_mode`, `content_bytes`, `app_version` and `content`, never the name or owner; only while `research_downloads_enabled` is on and the owner's latest research decision is a yes; recorded as `project.research_download` with empty details | 401, 403 `research_downloads_suspended`, 403 `research_not_allowed`, 404 |

- List params: `limit`/`offset`, `sort_by` (`updated_at` default desc, `inserted_at`, `name`, `content_bytes`), `search` (name; for admins also owner email), admin filters `account_id` and `app_mode`
- Another account's project is a 404, never a 403, so ids do not leak
- 422 on `content`: not base64, not gzip, not shaped as a JSON object (checked by its first and last characters, never parsed), or over a size limit

## Permissions

None beyond ownership: a project belongs to the account that saved it. Admins list metadata through the admin router, and read a project's content only when its owner allows research with it.

## Concurrency Invariants and Idempotency

`projects`: the per-account limit spans rows, so `create` takes a transaction-scoped advisory lock on `projects:<account_id>` before counting. Two saves at once cannot both pass the limit; `projects_concurrency_test.exs` races eight creates on real connections and expects exactly one. A save is an optimistic lock on `revision`.

No idempotency keys: saving twice creates two projects, as pressing Save twice on disk writes two files.

## Non-functional Requirements

- The app sends the document gzipped: a 7-storey building is a few hundred kB instead of several MB, and the request stays under `Plug.Parsers`' 8 MB default
- Inflation is bounded (`StabileoProjects.Content`), so a small upload cannot expand into a large one
- Content is stored in Postgres (`bytea`) for now; moving it to object storage is the infrastructure roadmap's hosted-storage step

## Dependencies

| Dependency | Purpose |
|------------|---------|
| `stabileo_auth` | Authentication plugs, consents (research flag in the admin listing) |
| `StabileoRepo.Features` | `cloud_projects_enabled` |

## Demo Data

None: seeds create accounts only.

## Test Scenarios

| Scenario | Expected Result |
|----------|-----------------|
| Save, update, save as new | One row, updated in place; then a second row |
| Content round trip | `GET /:id` answers the gzip that was sent |
| Another account's id | 404 for read, update and delete; row unchanged |
| Active project past `cloud_projects_limit` | 409 `project_limit_reached`; deleting one frees a slot, and updating one (the app's "replace") needs none |
| Flag off | 403 `cloud_projects_disabled` everywhere |
| Malformed or oversized content | 422 on `content`, nothing written |
| Save from a stale revision | 409 `project_conflict`, row unchanged |
| Delete | Row inactive, `content` cleared |
| Admin listing | Metadata and owner, no `content`; product token is a 401 |
