# Deploying: Cloudflare Pages frontends, one API host

Each environment is a Hetzner VM serving the backend API, plus two Cloudflare Pages projects
serving the app and the admin site:

| Environment | App | Admin | API | GitHub environment | cloud-init |
|---|---|---|---|---|---|
| staging | `https://staging.stabileo.com` | `https://admin.staging.stabileo.com` | `https://api.staging.stabileo.com` | `staging` | `infra/cloud-init/staging.yaml` |
| production | `stabileo.com` (`www` redirected by Cloudflare) | `https://admin.stabileo.com` | `https://api.stabileo.com` | `production` | `infra/cloud-init/production.yaml` |

Staging is migrated first; production keeps its current setup until its own cut-over.

The release is still built inside Nix on the CI runner, shipped with its signed Nix closure,
and swapped into place over SSH; only the frontends have moved off the host.

| Workflow | Trigger |
|---|---|
| `deploy.yml` | every push to `main` deploys production; a manual run picks the environment (default staging) |
| `rollback.yml` | manual, picks the environment and the target (`all`, `backend` or `frontends`; typed `CONFIRM` for a migration rollback) |
| `production-health.yml` | after every successful deploy or rollback, and hourly: checks production and staging from outside |

Per environment, a newer build cancels an older one still building, and the deploy and
rollback jobs share one group, so neither starts while the other holds the host.

## What runs where

```
Cloudflare Pages (infra/terraform)
+-- stabileo-app-<PAGES_SUFFIX>     the product site
+-- stabileo-admin-<PAGES_SUFFIX>   the admin site

host (Debian 13, infra/cloud-init/<environment>.yaml)
+-- Caddy                 TLS for the API domain, /api/* -> backend  (infra/caddy/Caddyfile)
+-- PostgreSQL            stabileo_staging, owner stabileo
+-- Nix (multi-user)      the release's runtime closure, imported on every deploy
+-- stabileo-backend      system unit, User=app                        (infra/systemd/stabileo-backend.service)
+-- /srv/stabileo/        owned by app
    +-- live/             the current release: backend/, caddy/, .env
    +-- releases/         the previous three, for rollback
    +-- gcroots/          keeps the Nix paths those releases need from being collected
    +-- incoming/         artifacts in flight
```

The backend listens on `127.0.0.1:4100` only, and Caddy serves only the API domain.

## Frontends

The Pages projects `stabileo-app-<PAGES_SUFFIX>` and `stabileo-admin-<PAGES_SUFFIX>` are
created with Terraform in `infra/terraform` (see its README; applied by a person, never CI).
Each build's `dist` gets a Pages worker from `infra/pages/<site>/` through
`infra/pages/prepare.sh`. The app worker reproduces the old Caddy routing: trailing-slash and
English-fallback redirects, per-language 404s, `/app` and `/demo` SPA fallbacks, and the
immutable `/assets` cache.

Tests: `make test.infra.pages`.

The browser calls the API cross-origin at `API_URL`, baked into both builds as `VITE_API_URL`.
CORS allows `APP_URL` and `ADMIN_FRONTEND_URL` by default; `CORS_ALLOWED_ORIGINS` overrides.

## Host

Caddy serves only `API_DOMAIN` and forwards `/api/*` to the backend on `127.0.0.1:4100`.
`/srv/stabileo/live` holds `backend/`, `caddy/` and `.env` -- no frontends any more.

Tests: `make test.infra.caddy`.

## Host prerequisites

`infra/cloud-init/<environment>.yaml` does all of it at first boot; `make cloud-init.render`
regenerates both files from `infra/caddy/` and `infra/systemd/`. Fill the three placeholders
(deploy public key, database password, Nix public key) and paste it as the server's cloud
config. Open 22, 80 and 443 in the Hetzner Cloud Firewall. Check with `cloud-init status --wait`
and `/var/log/cloud-init-output.log`.

What it leaves behind, for reference:

- user `app`, SSH key = the public half of `DEPLOY_SSH_KEY`, sudo only for the exact
  `systemctl`, `caddy validate` and `install` commands the playbooks run;
- multi-user Determinate Nix with `extra-trusted-public-keys` = the public half of `NIX_SIGNING_KEY` in `/etc/nix/nix.custom.conf`.
  `app` is an ordinary Nix user, never a `trusted-user`, so the daemon admits only signed paths;
- PostgreSQL role `stabileo` (`CREATEDB`, `pg_signal_backend` for a later restore flow) and the
  database `stabileo_staging`;
- Caddy with `/etc/caddy/Caddyfile`, `/etc/caddy/stabileo.env` (the API domain and
  `ROBOTS_TAG`: `noindex, nofollow` on staging, `all` on production); from Caddy's own apt
  repository (Debian 13 ships 2.6.2, too old for this Caddyfile);
- the `stabileo-backend` unit, enabled, started by the first deploy.

Generate the keys once:

```bash
ssh-keygen -t ed25519 -N '' -C stabileo-staging-deploy -f deploy_ed25519
nix key generate-secret --key-name stabileo-staging-1 > nix-signing.sec
nix key convert-secret-to-public < nix-signing.sec     # the cloud-init placeholder
```

## Settings

One set per GitHub environment (`staging`, `production`). Variables are plain, secrets are
masked. Values below are staging's; production uses `api.stabileo.com`, `stabileo.com` and
database `stabileo`.

| Name | Kind | Value |
|---|---|---|
| `DEPLOY_HOST` | variable | the VM's IP or `api.staging.stabileo.com` |
| `DEPLOY_USER` | variable | `app` |
| `DEPLOY_KNOWN_HOSTS` | variable | `ssh-keyscan -t ed25519 <host>`, fingerprint checked against `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` on the host |
| `DEPLOY_SSH_KEY` | secret | the private key |
| `NIX_SIGNING_KEY` | secret | contents of `nix-signing.sec` |
| `SECRET_KEY_BASE`, `JWT_SECRET` | secret | `make release.secrets`, or `openssl rand -base64 64` |
| `DATABASE_URL` | secret | `ecto://stabileo:<password>@localhost/stabileo_staging` |
| `PHX_HOST` | variable | the API host, `api.staging.stabileo.com` |
| `API_URL` | variable | `https://api.staging.stabileo.com` |
| `APP_URL` | variable | required; the product site URL, `https://staging.stabileo.com`. Google returns users to `APP_URL/api/v1/auth/google/callback` |
| `ADMIN_FRONTEND_URL` | variable | `https://admin.staging.stabileo.com` |
| `CF_ACCOUNT_ID` | variable | the Cloudflare account holding both Pages projects |
| `CF_API_TOKEN` | secret | a token with Pages Edit, used to publish the frontends |
| `PAGES_SUFFIX` | variable | `staging` or `production` |
| `TRUSTED_PROXIES` | variable | `127.0.0.1` (Caddy's `X-Forwarded-For` is believed) |
| `DEPLOY_ENV` | variable | `staging` or `prod` |
| `GOOGLE_CLIENT_ID` | variable | The admin site's OAuth client (Web application), redirect URI `https://api.staging.stabileo.com/api/v1/admin/auth/google/callback` |
| `GOOGLE_CLIENT_SECRET` | secret | |
| `GOOGLE_APP_CLIENT_ID` | variable | The product's OAuth client (Web application), its own, for users who sign in only with Google. Redirect URI `https://api.staging.stabileo.com/api/v1/auth/google/callback`; the consent screen open to any Google account (External, published). Unset, the product's sign-in with Google is unavailable |
| `GOOGLE_APP_CLIENT_SECRET` | secret | The product client's secret |
| `META_PIXEL_ID` | variable | optional; the Meta pixel. Unset, the browser loads no Meta tracker and the Conversions API sends nothing |
| `META_CAPI_ACCESS_TOKEN` | secret | optional; the Conversions API token (Events Manager -> the pixel -> Settings) |
| `META_CAPI_TEST_EVENT_CODE` | variable | optional, staging only; Conversions API events show under Test events and do not count toward campaigns |
| `GTM_CONTAINER_ID` | variable | optional; `GTM-XXXXXXX`. Unset, the browser loads no Google Tag Manager |
| `PORT`, `BIND_ADDRESS`, `POOL_SIZE`, `DATABASE_SSL`, `CORS_ALLOWED_ORIGINS`, `ADMIN_DOMAINS`, `*_TTL` | variable | optional; `backend/config/runtime.exs` is the reference |

Without the Google pair the admin site shows no sign-in button; add them and redeploy.

## What a deploy does

`deploy.yml`:

1. `build`: `make backend.release.build`, `make web.build`, `make admin.build`, the prerender
   gate; each `dist` is prepared with `infra/pages/prepare.sh` and checked against the Pages
   limits of 25 MiB per file and 20000 files; packages `backend/`, `caddy/Caddyfile`, the
   store paths the release references (`.github/scripts/release-store-paths.sh`) and their
   closure, signed with `NIX_SIGNING_KEY`;
2. `deploy`: uploads the tarball to `/srv/stabileo/incoming/` and runs
   `infra/ansible/deploy-app.yml`, which imports the closure, pins it against GC, writes `.env`,
   boots the new runtime config once (`eval ":ok"`) while the old release still serves, stops
   the backend, migrates, swaps `live/`, starts, and waits for `/api/v1/health`;
3. `publish-frontends` (matrix `app`/`admin`, after the backend is healthy): asserts the
   project's `production_branch` is `main`, runs `wrangler pages deploy --branch=main`, then
   verifies the live site and a hashed asset.

## First deploy, then the first admin

1. Both Pages projects exist (Terraform) and both environments are set up, including the
   Google clients on the API hosts' redirect URIs.
2. Host up, both DNS names pointing at it, settings filled: Actions -> **Deploy** -> Run
   workflow, pick the environment.
3. Allow the admins on the host (Google sign-in is limited to the allowlist plus the Workspace
   domains in `ADMIN_DOMAINS`):

```bash
ssh app@<host>
cd /srv/stabileo/live && set -a && . ./.env && set +a
RELEASE_DISTRIBUTION=none ./backend/bin/stabileo eval 'StabileoAuth.Release.allow_admin_email("you@lambdaclass.com")'
```

Logs: `journalctl -u stabileo-backend -f` (the `app` user is in `systemd-journal`) and
`journalctl -u caddy -f`.

## Health check

`production-health.yml` runs `scripts/production-health.mjs` against https://stabileo.com and
https://staging.stabileo.com after every successful deploy or rollback and every hour; with
`--api` it checks the API health at the API host. The site checks look at the landing,
`/en/blog/` and `/api/v1/health`; in headless Chromium `/app/basic` mounts the application,
the engine's WASM is served as `application/wasm` and instantiates, and the deployed engine (the
module the page loaded, called through its public `solve_2d`; production carries no test hooks)
solves a cantilever to its closed-form tip deflection, rotation and support reactions. A failing
site opens one issue, `Production health check failing: <site>` (labels `ci-failure`,
`production`), refreshed while it stays red and closed when it passes again.

    node scripts/production-health.mjs https://stabileo.com --api   # locally (web/ installed)
    gh workflow run production-health.yml -f sites=https://stabileo.com/no-such-site   # negative case

## Rollback

Actions -> **Rollback** (pick the environment and the target) swaps `live/` for the newest entry
in `releases/` and restarts the backend; `frontends` rolls back each Pages project to the
previous successful production deployment via the Cloudflare API. One step back per run. Tick
**rollback_db** and type `CONFIRM` only if the release being rolled back ran a bad migration.

## Production cut-over

Production can be deployed before any DNS changes: the release runs and answers on the host,
the frontends are already served from Pages, and nothing about the public names changes until
a person applies the Terraform records. The repository's Pages custom domain is kept, so
pointing DNS back at GitHub Pages remains a rollback path.

1. Fill the `production` GitHub environment settings, including `APP_URL`, `CF_ACCOUNT_ID`,
   `CF_API_TOKEN` and `PAGES_SUFFIX=production`. Until they are set, the build job's **Check
   deploy settings** step fails, so every push to `main` fails its production deploy without
   touching anything.
2. Run Terraform with `envs/production.tfvars` (see `infra/terraform/README.md`). It points
   `stabileo.com`, `admin.stabileo.com`, `www` and `api.stabileo.com` at Cloudflare, so it
   IS the DNS cut-over: run it only after step 3 succeeded against the Pages and host addresses.
3. Run **Deploy** for production manually (Actions -> **Deploy** -> Run workflow, pick
   `production`) and check `https://stabileo-app-production.pages.dev`,
   `https://stabileo-admin-production.pages.dev` and the host's `https://api.stabileo.com/api/v1/health`.
4. Update both Google OAuth clients' redirect URIs to `https://api.stabileo.com/...`.
5. Apply Terraform.
6. Run production-health.

The `api` host record is proxied by Cloudflare and Caddy on the host still obtains its own
certificate, so check Caddy's certificate issuance in `journalctl -u caddy` after the DNS change.
