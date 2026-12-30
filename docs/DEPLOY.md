# Deploying to one host per environment

Each environment is one Hetzner VM serving the app (landing + editor) and the admin site:

| Environment | App | Admin | GitHub environment | cloud-init |
|---|---|---|---|---|
| staging | `staging.stabileo.com` | `admin.staging.stabileo.com` | `staging` | `infra/cloud-init/staging.yaml` |
| production | `stabileo.com` (+ `www` redirect) | `admin.stabileo.com` | `production` | `infra/cloud-init/production.yaml` |

Production stays on GitHub Pages until the cut-over at the end of this page. The model is
scasaas's one-host deploy: the release is built inside Nix on the CI runner, shipped with its
signed Nix closure, and swapped into place over SSH.

| Workflow | Trigger |
|---|---|
| `deploy.yml` | every push to `main` deploys production; a manual run picks the environment (default staging) |
| `rollback.yml` | manual, picks the environment (typed `CONFIRM` for a migration rollback) |
| `production-health.yml` | after every successful deploy or rollback, and hourly: checks production and staging from outside |

Per environment, a newer build cancels an older one still building, and the deploy and
rollback jobs share one group, so neither starts while the other holds the host.

## What runs where

```
host (Debian 13, infra/cloud-init/<environment>.yaml)
+-- Caddy                 TLS, both static sites, /api/* -> backend     (infra/caddy/Caddyfile)
+-- PostgreSQL            stabileo_staging, owner stabileo
+-- Nix (multi-user)      the release's runtime closure, imported on every deploy
+-- stabileo-backend      system unit, User=app                        (infra/systemd/stabileo-backend.service)
+-- /srv/stabileo/        owned by app
    +-- live/             the current release: backend/, frontends/{app,admin}/, caddy/, .env
    +-- releases/         the previous three, for rollback
    +-- gcroots/          keeps the Nix paths those releases need from being collected
    +-- incoming/         artifacts in flight
```

The backend listens on `127.0.0.1:4100` only. Each site serves its static build and forwards
`/api/*` to it, so the browser calls the API same-origin: no CORS configuration. The admin's
Google sign-in starts and ends on the admin origin, which is why `API_URL` is the admin URL.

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
- Caddy with `/etc/caddy/Caddyfile`, `/etc/caddy/stabileo.env` (the domains, root and
  `ROBOTS_TAG`: `noindex, nofollow` on staging, `all` on production) and, on production,
  `/etc/caddy/sites.d/www-redirect.caddy`; from Caddy's own apt repository (Debian 13 ships
  2.6.2, too old for this Caddyfile);
- the `stabileo-backend` unit, enabled, started by the first deploy.

Generate the keys once:

```bash
ssh-keygen -t ed25519 -N '' -C stabileo-staging-deploy -f deploy_ed25519
nix key generate-secret --key-name stabileo-staging-1 > nix-signing.sec
nix key convert-secret-to-public < nix-signing.sec     # the cloud-init placeholder
```

## Settings

One set per GitHub environment (`staging`, `production`). Variables are plain, secrets are
masked. Values below are staging's; production uses `stabileo.com`, `admin.stabileo.com`,
database `stabileo` and `DEPLOY_ENV=prod`.

| Name | Kind | Value |
|---|---|---|
| `DEPLOY_HOST` | variable | the VM's IP or `staging.stabileo.com` |
| `DEPLOY_USER` | variable | `app` |
| `DEPLOY_KNOWN_HOSTS` | variable | `ssh-keyscan -t ed25519 <host>`, fingerprint checked against `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` on the host |
| `DEPLOY_SSH_KEY` | secret | the private key |
| `NIX_SIGNING_KEY` | secret | contents of `nix-signing.sec` |
| `SECRET_KEY_BASE`, `JWT_SECRET` | secret | `make release.secrets`, or `openssl rand -base64 64` |
| `DATABASE_URL` | secret | `ecto://stabileo:<password>@localhost/stabileo_staging` |
| `PHX_HOST` | variable | `staging.stabileo.com` |
| `API_URL` | variable | `https://admin.staging.stabileo.com` (the Google callback is built on it) |
| `ADMIN_FRONTEND_URL` | variable | `https://admin.staging.stabileo.com` |
| `TRUSTED_PROXIES` | variable | `127.0.0.1` (Caddy's `X-Forwarded-For` is believed) |
| `DEPLOY_ENV` | variable | `staging` or `prod` |
| `GOOGLE_CLIENT_ID` | variable | The admin site's OAuth client (Web application), redirect URI `https://admin.staging.stabileo.com/api/v1/admin/auth/google/callback` |
| `GOOGLE_CLIENT_SECRET` | secret | |
| `GOOGLE_APP_CLIENT_ID` | variable | The product's OAuth client (Web application), its own, for users who sign in only with Google. Redirect URI `https://staging.stabileo.com/api/v1/auth/google/callback`; the consent screen open to any Google account (External, published). Unset, the product's sign-in with Google is unavailable |
| `GOOGLE_APP_CLIENT_SECRET` | secret | The product client's secret |
| `APP_URL` | variable | optional; the product's URL, `https://PHX_HOST` when unset. Google returns users to `APP_URL/api/v1/auth/google/callback` |
| `META_PIXEL_ID` | variable | optional; the Meta pixel. Unset, the browser loads no Meta tracker and the Conversions API sends nothing |
| `OPENROUTER_API_KEY` | secret | optional; the OpenRouter key Stabileo AI runs on (`specs/services/ai.md`). Unset, Stabileo AI is not offered |
| `AI_PAYMENT_SOURCE` | variable | optional; `stripe` to let users buy Stabileo AI balance. Unset, there is no buying |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | secret | with `AI_PAYMENT_SOURCE=stripe`: the account's secret key (test-mode keys on staging) and the signing secret of a webhook endpoint at `https://<host>/api/v1/ai/payments/stripe/webhook` listening to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `refund.created` and `charge.dispute.created` |
| `BILLING_PROVIDER` | variable | optional; `simulated` (no money moves) or `paddle`, for plans and credit packs (`specs/services/billing.md`). Unset, there are no plans. Production (`DEPLOY_ENV=prod`) refuses `simulated` and Paddle's sandbox; `docs/billing/going-live.md` says when to set it there |
| `BILLING_SIMULATOR_SECRET` | secret | optional; signs the simulator's notifications. Unset, one is derived from `SECRET_KEY_BASE` |
| `PADDLE_ENVIRONMENT` | variable | with `BILLING_PROVIDER=paddle`: `sandbox`, or `live` on production, which a build without `live_allowed` refuses |
| `PADDLE_API_KEY` | secret | with `BILLING_PROVIDER=paddle`: an API key of that environment (`pdl_sdbx_apikey_…` or `pdl_live_apikey_…`) with the permissions in `docs/billing/paddle-sandbox.md` |
| `PADDLE_CLIENT_TOKEN` | variable | with `BILLING_PROVIDER=paddle`: that environment's client-side token (`test_…` or `live_…`); public by design, it only opens checkouts |
| `PADDLE_WEBHOOK_SECRET` | secret | with `BILLING_PROVIDER=paddle`: the secret key of the notification destination at `https://<host>/api/v1/billing/webhooks/paddle` |
| `META_CAPI_ACCESS_TOKEN` | secret | optional; the Conversions API token (Events Manager → the pixel → Settings) |
| `META_CAPI_TEST_EVENT_CODE` | variable | optional, staging only; Conversions API events show under Test events and do not count toward campaigns |
| `GTM_CONTAINER_ID` | variable | optional; `GTM-XXXXXXX`. Unset, the browser loads no Google Tag Manager |
| `TIKTOK_PIXEL_ID` | variable | optional; the TikTok pixel's code (TikTok Events Manager → the pixel). Unset, the browser loads no TikTok tracker and the Events API sends nothing. In the pixel's settings in Events Manager, switch off what it collects by itself (button clicks, page metadata, automatic advanced matching): Stabileo sends the events itself |
| `TIKTOK_EVENTS_ACCESS_TOKEN` | secret | optional; the Events API token (TikTok Events Manager → the pixel → Settings → Events API → Generate Access Token) |
| `TIKTOK_TEST_EVENT_CODE` | variable | optional, staging only; Events API events show under Test events and do not count toward campaigns |
| `X_PIXEL_ID` | variable | optional; the X pixel's id, like `oka17` (X Events Manager). Unset, the browser loads no X tracker and the Conversions API sends nothing |
| `X_CONVERSIONS_ACCESS_TOKEN` | secret | optional; the Conversion API token (X Events Manager → Install pixel → Manual → Conversion API → Generate access token) |
| `X_SIGN_UP_EVENT_ID` | variable | optional; the id of the event created in X Events Manager for a new account, `ol288` or `tw-oka17-ol288`. Unset, X is told of no sign-up |
| `X_FIRST_SAVE_EVENT_ID` | variable | optional; the same for the first saved project |
| `PRIVACY_REGISTER_ENDPOINT`, `PRIVACY_REGISTER_BUCKET` | variable | the private bucket of the erasure register of this environment, never shared with another: `https://<account>.r2.cloudflarestorage.com` and its name (`docs/privacy/restore.md`, "Setting it up") |
| `PRIVACY_REGISTER_ACCESS_KEY_ID`, `PRIVACY_REGISTER_SECRET_ACCESS_KEY` | secret | a token that reads and writes objects in that bucket and nothing else |
| `PRIVACY_REGISTER_KEY` | secret | signs the ledger: `openssl rand -base64 48`, with a second copy kept outside GitHub |
| `PRIVACY_REGISTER_PREVIOUS_KEYS` | secret | optional; the keys it had before, separated by commas, for as long as an entry they signed exists |
| `PRIVACY_REGISTER_REGION` | variable | optional; `auto`, which is what R2 uses |
| `PORT`, `BIND_ADDRESS`, `POOL_SIZE`, `DATABASE_SSL`, `CORS_ALLOWED_ORIGINS`, `ADMIN_DOMAINS`, `*_TTL` | variable | optional; `backend/config/runtime.exs` is the reference |

Without the Google pair the admin site shows no sign-in button; add them and redeploy.

## What a deploy does

`deploy.yml`:

1. `make backend.release.build`, `make web.build`, `make admin.build`,
   the prerender gate from the Pages deploy, `caddy validate`;
2. packages `backend/`, `frontends/app`, `frontends/admin`, `caddy/Caddyfile`, the store paths
   the release references (`.github/scripts/release-store-paths.sh`) and their closure, signed
   with `NIX_SIGNING_KEY`;
3. uploads the tarball to `/srv/stabileo/incoming/` and runs `infra/ansible/deploy-app.yml`,
   which imports the closure, pins it against GC, writes `.env`, boots the new runtime config
   once (`eval ":ok"`) while the old release still serves, checks the unit and the erasure register
   (it answers, is protected and agrees with the database) and stops there if it fails, installs
   the Caddyfile, stops the backend, migrates, swaps `live/`, starts, and waits for `/api/v1/health`.

## First deploy, then the first admin

1. Host up, both DNS names pointing at it, settings filled: Actions -> **Deploy** -> Run
   workflow, pick the environment.
   The first one of an environment stops at the preflight of the erasure register. Run
   `infra/ansible/privacy-register-setup.yml` once, as root, with `first_use=true` and the
   `release_dir` the deploy left, and deploy again (`docs/privacy/restore.md`).
2. Allow the admins on the host (Google sign-in is limited to the allowlist plus the Workspace
   domains in `ADMIN_DOMAINS`):

```bash
ssh app@<host>
cd /srv/stabileo/live && set -a && . ./.env && set +a
RELEASE_DISTRIBUTION=none ./backend/bin/stabileo eval 'StabileoAuth.Release.allow_admin_email("you@lambdaclass.com")'
```

Logs: `journalctl -u stabileo-backend -f` (the `app` user is in `systemd-journal`) and
`journalctl -u caddy -f`.

If `/api/v1/health` answers 503 with `privacy_gate: held`, the node is up but closed on purpose:
the erasure register and the database do not agree, or the machine started again and the storage does not
answer. `journalctl -u stabileo-backend | grep "privacy
gate"` says why and `docs/privacy/restore.md` what to do. Do not roll back to get around it.

## Health check

`production-health.yml` runs `scripts/production-health.mjs` against https://stabileo.com and
https://staging.stabileo.com after every successful deploy or rollback and every hour: the landing,
`/en/blog/` and `/api/v1/health` answer; in headless Chromium `/app/basic` mounts the application,
the engine's WASM is served as `application/wasm` and instantiates, and the deployed engine (the
module the page loaded, called through its public `solve_2d`; production carries no test hooks)
solves a cantilever to its closed-form tip deflection, rotation and support reactions. A failing
site, or one whose erasure register has not answered for a quarter of an hour (`privacy_register: warn`),
opens one issue, `Production health check failing: <site>` (labels `ci-failure`,
`production`), refreshed while it stays red and closed when it passes again.

    node scripts/production-health.mjs https://stabileo.com          # locally (web/ installed)
    gh workflow run production-health.yml -f sites=https://stabileo.com/no-such-site   # negative case

## Rollback

Actions -> **Rollback** (pick the environment) swaps `live/` for the newest entry in `releases/` and restarts
the backend; one step back per run. Tick **rollback_db** and type `CONFIRM` only if the release
being rolled back ran a bad migration.

It refuses, before stopping the service, to go back to a release that does not know the erasure register once
anything was recorded in it: recover by deploying a compatible version (`docs/privacy/restore.md`, "Rolling
back").

## Production cut-over

Production can be deployed before any DNS changes: the release runs and answers on the host,
and Caddy keeps retrying certificate issuance until the names resolve to it.

1. Create the production host with `infra/cloud-init/production.yaml`, fill the `production`
   environment (`DEPLOY_HOST`, `DEPLOY_KNOWN_HOSTS`, the Google client with
   `https://admin.stabileo.com/api/v1/admin/auth/google/callback` registered), run **Deploy**
   for `production`, allow the admin emails.
2. Check the host directly: `curl -sk --resolve stabileo.com:443:<ip> https://stabileo.com/`
   answers the landing (self-signed until DNS moves), `/api/v1/health` passes.
3. In Cloudflare, point `stabileo.com` (A), `www` and `admin` at the host, DNS only. Caddy
   obtains the three certificates within a minute.

Done on 2026-10-26. The Pages workflow and `web/public/CNAME` are gone; the repository's Pages
custom domain is kept so pointing DNS back at GitHub Pages remains a rollback path.
