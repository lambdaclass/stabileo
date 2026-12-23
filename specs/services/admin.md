# Admin

## Description

The internal admin site: Stabileo staff sign in separately from the product, manage accounts, flip runtime settings and keep the admin allowlist. Backend in `stabileo_auth` (`StabileoAuth.AdminRouter`); frontend is a second entry (`web/admin.html`) of the web app, built and served on its own.

There are no organizations, roles or permissions yet. An admin is an account whose email:

1. is at an allowed Google Workspace domain (`config :stabileo_auth, :admin_domains`, default `lambdaclass.com`, `ergodicgroup.com`), and
2. is on the admin allowlist (`admin_allowed_emails`, active row), which admins edit from the site.

Both are re-checked on every request. Sign-in is with Google (`StabileoAuth.GoogleOAuth`, Assent), which must also report the email verified and the Workspace domain (`hd`) as allowed. Password sign-in exists only where `config :stabileo_auth, :admin_password_login` is true (dev and test), for working without Google credentials.

Roles, organizations, venues, impersonation and password reset arrive with tenancy and email.

## Features

- Admin sign-in with Google, limited to the allowed domains and the allowlist; password sign-in in dev/test only
- Admin tokens separate from product tokens: product routes reject them and vice versa
- Privacy requests (`/api/v1/admin/privacy`, `specs/services/privacy.md`): the inbox of erasure, access, objection, cancellation and withdrawal requests. The user drawer separates Disable, Force logout and Manage erasure
- Accounts: list with search, status, channel, category (new, active, occasional, dormant, never returned, under the definition of active the request sends) and activity filters, sorting (by last activity too) and pagination; detail with live session count, Google's given and family name and picture, the sign-up and last address with their approximate place; disable (revokes every session), enable, force logout
- An active account is one whose `last_active_at` falls in the window asked for (`active_within=N` days); `inactive_for=N` keeps the ones not seen in N days, never-seen included
- Annotations: what admins note about an account (name, company, job title, country, institution, notes), one row per account in `account_annotations`, kept apart from the account's own fields, which it never writes. The admin site shows it beside them, in brackets
- Institutions: universities, companies and other bodies, each with optional email domains (`institution_domains`, one institution per domain). An account belongs to the institution an admin assigned in its annotation (while it is active) or, failing that, to the one owning its email's domain or a parent domain (`fi.uba.ar` takes `alumnos.fi.uba.ar`): admin-made institutions before automatic ones, then the longest domain. Every email domain that is not a public mailbox gets an automatic institution named after it, at sign-up and when the app starts; editing one makes it the admins'. An admin-made institution can take an automatic one's domain, or claim a parent of it: the automatic one is hidden and the accounts assigned to it follow. Removing an institution frees its assigned accounts and hides it, keeping its domains so they are not made automatic again; any institution can take them
- Map: where the accounts the list's filters select are, by country and by city, from the last address (falling back to the sign-up's) or the sign-up address
- Approximate place of an address (`StabileoAuth.Geo`): read on this server from an MMDB database held in memory, so no address goes to another service. `GEOIP_DATABASE` names it: `dbip-city-lite` (production default, about 130 MB in memory) or `dbip-country-lite` (DB-IP's free monthly editions, CC BY 4.0, credited on the map page), an URL or path to an `.mmdb`(`.gz`), or `off`. It is downloaded at boot and checked daily, since the release runs on a read-only file system; until it loads, places are null and the map says so. Places are computed at read time, never stored
- Settings: turn product user sign-in (`user_login_enabled`) on and off, live, no redeploy. Off by default
- Allowlist: list, add and remove admin emails; only emails at allowed domains; an admin cannot remove themselves

## Data Model

| Table | Columns that matter | Ownership |
|-------|---------------------|-----------|
| `system_settings` | `key` (unique), `value` (JSON map), `description` | Global. Written only through `StabileoRepo.SystemSettings` |
| `institutions` | `name`, `kind`, `country`, `city`, `engineering`, `website`, `notes`, `is_active`, `auto`, `created_by_id` | Global, admins only |
| `institution_domains` | `institution_id`, `domain` (unique, lowercased, no `@`) | Belongs to an institution |
| `account_annotations` | `account_id` (unique), `name`, `company`, `job_title`, `country`, `institution_id` (nilified when the institution goes), `notes`, `updated_by_id` | Admins' notes on an account |
| `admin_allowed_emails` | `email` (unique, lowercased), `is_active`, `added_by_id` (account, nullable: release task or seed) | Global. Removing sets `is_active = false`; re-adding reactivates the row |

Also reads and writes `accounts.is_active`, `accounts.email_verified_at` and `sessions.revoked_at`.

## Endpoints

Prefix `/api/v1/admin`, router `StabileoAuth.AdminRouter`. `/auth/*` sign-in routes run `:api` (the Google ones also fetch the cookie session that carries OAuth state); everything else adds `:admin_authenticated` (`StabileoAuth.Plugs.Authenticate, app: "admin"`).

| Method | Path | Success | Errors |
|--------|------|---------|--------|
| `GET` | `/auth/config` | `200 {password_login: bool, google_login: bool}` | — |
| `GET` | `/auth/google` | `302` to Google | `302` to `<admin>/oauth/callback?oauth_error=oauth_unavailable` when Google is not configured |
| `GET` | `/auth/google/callback` | `302` to `<admin>/oauth/callback?code=<one-time code>` | `302` to `<admin>/oauth/callback?oauth_error=<code>` (below) |
| `POST` | `/auth/oauth/exchange` | `200 <admin session>` | 401 `invalid_or_expired_code` |
| `POST` | `/auth/login` | `200 <admin session>` | 404 `not_found` when password sign-in is off; 401 `invalid_credentials` (also for a valid account that is not an admin) |
| `POST` | `/auth/refresh` | `200 <admin session>` | 401 `refresh_failed` |
| `DELETE` | `/auth/logout` | `200 {message}` | never fails |
| `GET` | `/auth/me` | `200 {data: <account>}` | 401 |
| `GET` | `/users` | `200 {data: [<admin account>], meta: {total, limit, offset}}` | 401 |
| `PUT` | `/users/:id/annotation` | `200 {data: <admin account>}`; any of `name`, `company`, `job_title`, `country`, `institution_id`, `notes`, a blank one clears it; recorded as `account.annotate` with the names of the fields sent, never their values | 401, 404, 422 (`institution_id` does not exist, `country` not two letters) |
| `GET` | `/institutions` | `200 {data: [<institution>], meta}`; `search` (name or domain), `kind`, `sort_by` `name`/`inserted_at`/`country` | 401 |
| `GET` | `/institutions/options` | `200 {data: [{id, name}]}`, every active one by name | 401 |
| `POST` | `/institutions` | `201 {data: <institution>}`; `domains` replaces the set; recorded | 401, 422 (`name`, `kind`, `country`, `domains`: bad, more than 20, or another institution's) |
| `GET`, `PUT`, `DELETE` | `/institutions/:id` | `200 {data: <institution>}`; `DELETE` answers it with `is_active: false`; recorded | 401, 404, 422 |
| `GET` | `/users/map` | `200 {data: <user map>}`; takes the list's filters and `basis` (`last`, default, or `signup`) | 401 |
| `GET` | `/users/:id` | `200 {data: <admin account>}` | 401, 404 |
| `POST` | `/users/:id/disable` | `200 {data: <admin account>}` | 401, 404, 422 `cannot_disable_self` |
| `POST` | `/users/:id/enable` | `200 {data: <admin account>}` | 401, 404, 409 `erasure_in_progress` (an erasure of the account is open) |
| `POST` | `/users/:id/force-logout` | `200 {data: <admin account>, revoked: <count>}` | 401, 404 |
| `GET` | `/settings` | `200 {data: <settings>}` | 401 |
| `PUT` | `/settings` | `200 {data: <settings>}`; any subset of the three flags, recorded in the audit log | 401, 422 `validation_error` (a flag that is not a boolean, or no known flag) |
| `GET` | `/audit-log` | `200 {data: [<admin action>], meta}`; newest first, filters `action`, `admin_id`, `target_id` | 401 |
| `GET` | `/allowed-emails` | `200 {data: [<allowed email>], meta: {total, limit, offset}}` | 401 |
| `POST` | `/allowed-emails` | `201 {data: <allowed email>}` (also reactivates a removed one) | 401, 422 `validation_error` (`details.email`: bad format, domain not allowed, already allowed) |
| `DELETE` | `/allowed-emails/:id` | `200 {data: <allowed email>}` (`is_active: false`) | 401, 404, 422 `cannot_remove_self` |

`oauth_error` codes: `provider_error` (Google answered with an error or the user cancelled), `invalid_state`, `callback_failed`, `email_not_verified`, `domain_not_allowed` (email or `hd` outside the allowed domains), `email_not_allowed` (not on the allowlist), `account_disabled`, `oauth_unavailable`.

The one-time code is a JWT (`type: "admin_oauth_code"`) valid for 60 seconds, naming the session it may open; the exchange issues the token pair for that session. Tokens never appear in a URL.

List params (`GET /users`, `GET /allowed-emails`):

| Param | Values | Default |
|-------|--------|---------|
| `limit` | 1..100 (clamped) | 50 |
| `offset` | ≥ 0 | 0 |
| `sort_by` | `/users`: `inserted_at`, `last_sign_in_at`, `last_active_at`, `email`, `name`. `/allowed-emails`: `email`, `inserted_at` | `inserted_at` |
| `sort_dir` | `asc`, `desc` | `desc` |
| `status` | `active`, `disabled`, `all` (`/allowed-emails` defaults to `active`) | `all` |
| `search` | case-insensitive substring of email (and name, for `/users`) | — |
| `institution` | `/users` and `/users/map`: an institution id, or `none`; anything else matches no account | — |
| `active_within`, `inactive_for` | `/users` and `/users/map`: a whole number of days, 1..3650 (capped); anything else filters nothing | — |

Shapes:

- `<admin session>`: `{ "access_token", "refresh_token", "expires_in", "account": <account> }`, same as the product session (`specs/services/accounts.md`).
- `<admin account>`: `<account>` plus `{ "is_active", "last_sign_in_at", "last_active_at", "active_sessions", "is_admin", "consents", "project_count", "given_name", "family_name", "picture_url", "signup_ip", "signup_place", "last_ip", "last_place", "annotation", "institution" }`; `annotation` is null or `{name, company, job_title, country, institution_id, notes, updated_at}`, `institution` null or `{id, name, source: "manual" | "domain"}`. `last_active_at` is when a session was last handed out: an open app refreshes its session every few minutes. Sign-up counts as a sign-in. A `<place>` is `{ "country" (ISO alpha-2), "region", "city", "lat", "lon" }` or null.
- `<user map>`: `{ "basis", "total" (accounts selected), "located", "geo" (`off`, `loading`, `ready`), "countries": [{"country", "count"}], "cities": [{"country", "region", "city", "lat", "lon", "count"}] }`, most first, at most 500 cities.
- `<settings>`: `{ "user_login_enabled": bool, "usage_telemetry_enabled": bool, "cloud_projects_enabled": bool, "save_requires_account": bool, "assignments_enabled": bool, "editor_requires_account": bool, "cloud_projects_limit": 1..100, "terms_version": string }`; `terms_version` is read-only, set in `StabileoAuth.Consents`.
- `<admin action>`: `{ "id", "action", "target_type", "target_id", "details", "admin": {"id", "email"} | null, "inserted_at" }`. Actions: `account.disable`, `account.enable`, `account.force_logout`, `account.annotate`, `settings.update`, `allowlist.add`, `allowlist.remove`, `feedback.status`, `institution.create`, `institution.update`, `institution.remove`, `project.research_download`.
- `<institution>`: `{ "id", "auto", "name", "kind" (`university`, `company`, `government`, `professional`, `school`, `other`), "country", "city", "engineering", "website", "notes", "is_active", "domains": [string], "accounts", "inserted_at", "updated_at" }`.

Projects (`/api/v1/admin/projects`) and metrics and feedback (`/api/v1/admin/insights`) are their own routers: `specs/services/projects.md`, `specs/services/insights.md`.
- `<allowed email>`: `{ "id", "email", "is_active", "added_by": {"id", "email"} | null, "inserted_at", "updated_at" }`.

401 bodies from the admin pipeline: `missing_token`, `invalid_token` (bad, expired, or a product token), `not_admin` (the email left the allowlist or the allowed domains), `account_disabled`.

## Permissions

One gate: being an admin (allowed domain + active allowlist row), re-checked on every request, so removing an email takes effect on the next call.

## Concurrency Invariants and Idempotency

- `system_settings.key`: uniqueness (unique index); writes upsert on the key.
- `institution_domains.domain` and `account_annotations.account_id`: uniqueness (unique indexes). A domain another institution holds is refused before inserting, and the index refuses a concurrent one; annotations are read-then-upsert, last write wins.
- `admin_allowed_emails.email`: uniqueness (unique index, stored lowercased); adding an existing email reactivates it with one upsert, so two concurrent adds leave one row. Pinned by a duplicate-insert test.
- Disable and force-logout revoke with one `UPDATE ... WHERE revoked_at IS NULL`.

None of these controllers is covered by idempotency: the auth ones carry credentials, and the rest are naturally idempotent.

## Non-functional Requirements

- Admin refresh tokens live 4 hours (product: 7 days)
- Tokens carry an `app` claim (`"admin"` / `"app"`); each side rejects the other's
- An admin cannot disable themselves or remove themselves from the allowlist
- Google sign-in requires `email_verified` and an allowed `hd`; vertex checks the email suffix only

## Dependencies

| Dependency | Purpose |
|------------|---------|
| `assent` | Google OAuth (authorize URL, callback, userinfo) |
| `locus` | Reads the MMDB geolocation database (`StabileoAuth.Geo.Mmdb`); `StabileoAuth.Geo.DbIp` fetches DB-IP's monthly file |

Configuration: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `API_URL` (builds the callback `<API_URL>/api/v1/admin/auth/google/callback`), `ADMIN_FRONTEND_URL`, optional `ADMIN_DOMAINS` (comma-separated), optional `GEOIP_DATABASE`. Addresses are right only behind trusted proxies: `TRUSTED_PROXIES` defaults to loopback, where Caddy runs. Without the Google credentials, `google_login` is false and the button is hidden.

## Demo Data

Seeds create `admin@stabileo.com` / `stabileo-demo-password` and allowlist it; dev config adds `stabileo.com` to the allowed domains so that seeded admin works with password sign-in. Production gets its first admin with `bin/stabileo eval 'StabileoAuth.Release.allow_admin_email("you@lambdaclass.com")'`. Tests use their own `admin@example.com`.

## Test Scenarios

| Scenario | Expected Result |
|----------|-----------------|
| Google callback: verified, allowed `hd`, allowlisted | Redirect with a code; the exchange answers admin tokens; a new account is created verified if none existed |
| Google callback for an existing account nobody verified (a product sign-up) | The account becomes verified; its password is replaced and its sessions revoked, since whoever signed it up may not own the address |
| Google callback: not verified / `hd` or email domain not allowed / not allowlisted / disabled account | Redirect with the matching `oauth_error`, no session |
| Code reused, expired, or of another type | 401 `invalid_or_expired_code` |
| Password sign-in with `admin_password_login` off | 404 |
| Product account with an allowlisted email | No admin access: password sign-in is dev-only, and Google sign-in needs the Workspace identity |
| Toggle `user_login_enabled` | `PUT /settings` persists; product Google sign-in answers `user_login_disabled` while off |
| An audit row that cannot be written | The action is rolled back (`AdminAudit.run/3` wraps both in one transaction) |
| Add allowlist email: outside the domains / bad format / already active | 422 with `details.email` |
| Add a removed email again | 201, same row reactivated |
| Remove self | 422 `cannot_remove_self` |
| Removed email's admin token | 401 `not_admin` on the next request |
| `/users?active_within=7` / `inactive_for=7` | Only accounts seen in the last week / only the others, never-seen included; a window that is not a positive whole number filters nothing |
| `/users?sort_by=last_active_at` | Most recent first, never-seen last either way |
| `/users/map` | Countries and cities counted from the last address, the sign-up's when there is none; `basis=signup` counts sign-up addresses; the list's filters apply |
| An address the database cannot place, or no database | `*_place` null, not counted as located; `geo` says why |
