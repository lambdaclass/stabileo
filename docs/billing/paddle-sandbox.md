# Paddle Sandbox

How to connect a test deployment to Paddle Billing's sandbox without sharing any secret. Everything here is sandbox: this build refuses live keys (`StabileoBilling.live_allowed?/0` is false). Facts checked on 2026-12-18 against developer.paddle.com (API key permissions, the notification setting object).

## 1. Account

Create a sandbox account at `https://sandbox-vendors.paddle.com` (separate from any live account). Sandbox domains need no approval.

## 2. Default payment link

Paddle > Checkout > Checkout settings > Default payment link. Set it to the test deployment's app:

```
https://<host>/app
```

Paddle appends `?_ptxn=txn_…`; the app opens that transaction in Paddle's overlay. Paddle refuses to create transactions until this is set.

## 3. Catalog

Either let the admin create it (Monetización > Catálogo > "Crear en el proveedor", which needs `product.write` and `price.write`), or create it by hand and link it (Monetización > Catálogo, the version's provider ids):

| Product (tax category: standard) | Price | Billing cycle |
|---|---|---|
| Stabileo Pro | USD 20.00 (`2000`) | month, 1 |
| 500 credits | USD 10.00 (`1000`) | one-time |
| 1,500 credits | USD 25.00 (`2500`) | one-time |

Credits per product are set in Stabileo, not in Paddle. Quantity: minimum 1, maximum 1.

## 4. API key (minimum permissions)

Developer tools > Authentication > API keys > New API key. Name it for the deployment, give it an expiry (90 days by default), and only:

| Permission | Used for |
|---|---|
| `customer.write` | Creating the customer before the first checkout (includes read) |
| `address.read` | Reading a transaction with `include=address` (refetching an incomplete one, its country); Paddle needs read permission for every included entity |
| `customer_portal_session.write` | "Facturación y comprobantes" |
| `transaction.write` | Checkouts, payment method updates, reading transactions and invoices (includes read) |
| `subscription.write` | Cancel, take back a cancellation, change plan (includes read) |
| `adjustment.write` | Refunds from the admin (includes read) |
| `product.write`, `price.write` | Only if the admin creates the catalog; otherwise `product.read`, `price.read` |
| `notification.read` | Reconciliation: replaying `GET /events` after a delivery was missed |
| `notification_setting.read` | The pre-start check (`doctor.mjs --online`): the destination's address, events, version, traffic and secret |
| `notification_simulation.write` | Only to run Paddle's webhook simulator from the API |

The key must start with `pdl_sdbx_apikey_`. Never give it `notification_setting.write`: a key with it can create a destination that receives every payload.

## 5. Client-side token

Developer tools > Authentication > Client-side tokens > New. It starts with `test_`. It is public by design: it only opens checkouts.

## 6. Notification destination

Developer tools > Notifications > New destination. The pre-start check fails on any of these that differs:

| Field | Value |
|---|---|
| Type | URL (webhook), never email |
| URL | exactly `PADDLE_WEBHOOK_URL`: `https://`, the tunnel's host, port 443, path `/api/v1/billing/webhooks/paddle`, no query |
| API version | 1 |
| Traffic | platform and simulation (`traffic_source: all`), so Paddle's simulator reaches it too |
| Include sensitive fields | off |
| Active | on |
| Events | `transaction.paid`, `transaction.completed`, `transaction.updated`, `transaction.payment_failed`, `transaction.past_due`, `transaction.canceled`, `subscription.created`, `subscription.activated`, `subscription.updated`, `subscription.canceled`, `subscription.past_due`, `subscription.paused`, `subscription.resumed`, `adjustment.created`, `adjustment.updated` (others only warn). The list is `scripts/billing-sandbox/paddle-events.json`: the doctor reads it, and tests check that this row and the backend's example notifications name the same 15 |

Copy the destination's id (`ntfset_…`) and its secret key (`pdl_ntfset_…`). Sandbox retries three times within about two minutes. Reconciliation covers what it misses: every hour it replays Paddle's event log (kept 90 days) from where it last stopped, then sweeps transactions updated since its watermark. A run stopped by a rate limit, an error or its page cap is never taken as complete. The admin's Reconciliation page shows where each step stands.

## 7. Secrets in the deployment

In GitHub > Settings > Environments > the test deployment's environment (never `production`):

| Name | Kind | Value |
|---|---|---|
| `BILLING_PROVIDER` | variable | `paddle` |
| `PADDLE_ENVIRONMENT` | variable | `sandbox` |
| `PADDLE_CLIENT_TOKEN` | variable | the `test_…` token |
| `PADDLE_API_KEY` | secret | the `pdl_sdbx_apikey_…` key |
| `PADDLE_WEBHOOK_SECRET` | secret | the `pdl_ntfset_…` secret |

Deploy; then in the admin: Monetización shows "Proveedor: paddle" and no configuration problem. Give yourself the role with `bin/stabileo eval 'StabileoBilling.Release.grant_role("you@…", "manager")'` and turn plans on (Política y accesos > on, with a reason).

## 8. Test cards

| Card | Result |
|---|---|
| 4242 4242 4242 4242 | Approved, no 3DS |
| 4000 0038 0000 0446 | Approved with 3DS |
| 4000 0000 0000 0002 | Declined |
| 4000 0027 6000 3184 | Approved, then declined on later charges |

Any name, any future expiry, any CVC. Test cards do not work on live accounts and live cards do not work in sandbox.

## 9. Content Security Policy

If the CSP in `nginx.conf` is enforced, it must allow `https://cdn.paddle.com` in `script-src`, `https://sandbox-buy.paddle.com` and `https://buy.paddle.com` in `frame-src`, and `https://*.paddle.com` in `connect-src` (already in the report-only policy).

## 10. Turning it off

Admin > Monetización > Política y accesos > off (hides plans, keeps everything recorded), or unset `BILLING_PROVIDER` and deploy. Nothing already granted is removed.

## 11. An isolated environment for Sandbox

The deploy workflow knows only `staging` and `production`, and both are shared. Sandbox needs none of them, and needs nothing on the internet except one door for Paddle's notifications. Nothing below is running. It waits for the credentials and an explicit go-ahead.

### Five addresses, not to be confused

| What | Where | Who reaches it |
|---|---|---|
| Default payment link (§2) | the test frontend's `/app` | the buyer's browser, after Paddle's checkout |
| Test frontend | `http://localhost:4070` (`make web.run`, instance 7) | only this machine |
| Webhook endpoint (§6) | `https://<tunnel>/api/v1/billing/webhooks/paddle` = `PADDLE_WEBHOOK_URL` | Paddle, through the tunnel |
| Local gate | `127.0.0.1:4190` (`webhook-gate.mjs`) | only the tunnel |
| Sandbox backend and database | `127.0.0.1:4170`, database `stabileo_sandbox_7` | the gate (one path), the test frontend |

The admin site (`localhost:4071`) and the frontend are never behind the tunnel. The rehearsal checks that 4070 and 4071 are never reached through the gate, whatever the request target or `Host` header says, and that 4170 and 4190 listen on 127.0.0.1 only.

### Connection checklist, in the order it has to happen

Where things stand (2026-12-18), outside this repository:

| Item | State | Who and when |
|---|---|---|
| Sandbox account | created (reported) | — |
| API key and client-side token, in the Keychain | created (reported); `make billing.sandbox.check` must show them `present` | — |
| `notification_setting.read` on the key | added (reported); not yet proven: only the online doctor (step 8) shows the key can read the destination | in the authorized session |
| Default payment link (§2) | not set; Paddle refuses checkouts until it is. It points at the test frontend's `/app`; if the panel does not accept a local address, the frontend needs an https address of its own (never the gate's tunnel) | before the first checkout |
| Notification destination | not created; it is created by hand (step 4) before the four values are asked for the full start | in the authorized session, after the tunnel |
| Destination id and secret, in the Keychain | missing until the destination exists | step 5 |
| A real sandbox test (simulation or checkout with a test card) | not run | step 10 |

The local work does not wait for any of these: the rehearsal (`make billing.sandbox.rehearsal`) runs the whole procedure with fictitious values. Steps 2 onwards need an explicit go-ahead, and none of them is run by this repository on its own. No key is ever asked for in a chat.

1. **Partial check** (no go-ahead needed). `make billing.sandbox.check` must say `present` for `PADDLE_API_KEY` and `PADDLE_CLIENT_TOKEN`, `missing` for `PADDLE_WEBHOOK_SECRET` and `PADDLE_NOTIFICATION_SETTING_ID`, and print no value.
2. **Bootstrap the door.** `make billing.sandbox.bootstrap` in its own terminal. The gate on 127.0.0.1:4190 answers 503 to everything, reads no secret and has no upstream. Then `make billing.sandbox.port-owner MODE=bootstrap` must PASS: only that gate holds the port, on 127.0.0.1. If an instance claimed as 9 exists, its backend would use 4190: the doctor fails on it.
3. **Open the tunnel, with the go-ahead.** `cloudflared tunnel --url http://127.0.0.1:4190`, nothing else and no other port. Note the `https://<random>.trycloudflare.com` it prints. The webhook URL is that address plus `/api/v1/billing/webhooks/paddle`; `curl -s -o /dev/null -w '%{http_code}' -X POST <that URL>` must answer 503.
4. **Create the destination by hand** in the Paddle panel (Developer tools > Notifications > New destination), with the fields of §6 and the 15 events of `scripts/billing-sandbox/paddle-events.json`. The API key is never given `notification_setting.write`, so nothing here creates it from the command line. Paddle may probe it; it gets 503.
5. **Keep its two values** in the Keychain, each typed at `security`'s own prompt:

   ```
   security add-generic-password -U -s stabileo-paddle-sandbox -a PADDLE_WEBHOOK_SECRET -w
   security add-generic-password -U -s stabileo-paddle-sandbox -a PADDLE_NOTIFICATION_SETTING_ID -w
   ```

   `make billing.sandbox.check` must now say four `present`.
6. **Load the four and the URL** in the shell that starts things: `source scripts/billing-sandbox/secrets.sh` (bash or zsh; all four or none, no value printed), then `export PADDLE_WEBHOOK_URL=https://<random>.trycloudflare.com/api/v1/billing/webhooks/paddle`.
7. **Start the isolated backend** in its own terminal: `make billing.sandbox.backend` (instance 7: 127.0.0.1:4170, database `stabileo_sandbox_7`). It runs the doctor first.
8. **Check against Paddle.** `make billing.sandbox.doctor`: one GET to the sandbox API. It proves the key is accepted, that it can read the destination (so `notification_setting.read` took effect), that the secret is that destination's own (by digest), and that its URL, type, version, traffic, sensitive fields and events are those of §6.
9. **Replace the bootstrap with the gate.** `DOCTOR_ONLINE=1 make billing.sandbox.takeover` in the shell with the secrets. It runs the doctor, checks the port is held by the bootstrap gate and by nothing else, stops it and listens in its place. The port is free only for that instant. Then `make billing.sandbox.port-owner` must PASS for the gate. If it fails, stop the tunnel before anything else: something other than the gate holds the port.
10. **Test.** Paddle > Developer tools > Simulations, or a checkout from the test frontend with a test card (§8). The admin's Monetización shows the events, the credits and the reconciliation.
11. **Shut down.** `touch ~/.config/stabileo/paddle-gate.off` closes the door at once (503). Stop the tunnel first, then the gate and the backend. In Paddle, deactivate the temporary destination (or delete it). When the test is over, `security delete-generic-password -s stabileo-paddle-sandbox -a <name>` for each of the four.

**The default payment link is not the webhook.** The default payment link (§2) is where Paddle sends the buyer's browser after a checkout: the test frontend's `/app`. The webhook URL is where Paddle's servers send notifications: the tunnel's address of the gate. Neither is ever the other, and the frontend is never behind the tunnel.

**A new tunnel address.** A quick tunnel gets a new random address every time it starts. Then: update the destination's URL in the panel, `export PADDLE_WEBHOOK_URL` again, and run `make billing.sandbox.doctor` before letting anything through. The secret and the id stay the same. A destination left pointing at an address that is no longer ours is deactivated at once.

### What each piece does

**secrets.sh.** Sourced from bash or from macOS's zsh. It clears every variable it manages, reads and checks the four values, and exports them together, or none and returns 1. A prefix does not prove a value belongs to the sandbox account: that is what the doctor's online part is for.

**doctor.mjs.** Without `--online`: the four values loaded together, sandbox environment and provider, `PADDLE_WEBHOOK_URL` an https address of the webhook path, the isolated database, loopback only, no staging or production `DATABASE_URL`, the gate's off file. With `--online`: one GET to `/notification-settings/{id}` on the sandbox API, nothing else. It prints PASS, WARN and FAIL lines only, never a value.

**The gate** (`webhook-gate.mjs`, 127.0.0.1:4190). The only thing a tunnel may point at. The signature is checked on the raw bytes before anything in the body is read; nothing about an unauthenticated request is logged beyond its outcome; malformed input of any shape (signature headers, bodies, broken HTTP) is refused and never takes it down.

| Request | Answer | Reaches the backend |
|---|---|---|
| `POST /api/v1/billing/webhooks/paddle`, JSON, valid `Paddle-Signature` over the raw body, timestamp within 5 s | 200 when the backend answers 2xx; 502 for any other answer (a notification it could not store is 503 there); 504 if it takes over 10 s | yes, byte for byte, with only the signature header |
| Any other path, a query string, another method, another content type | 404 / 405 / 415 | no |
| Missing, malformed, wrong or stale signature | 401 | no |
| Signed, but not JSON | 400 | no |
| Over 256 KiB, or over 120 a minute | 413 / 429 | no |
| While `~/.config/stabileo/paddle-gate.off` exists, or in bootstrap mode | 503 | no |

**Receiving a notification.** The backend answers 200 only once the event and the job that applies it are stored, in one transaction, and nothing slow runs before that answer: applying it, and asking Paddle for a transaction again, happen in the job (`StabileoBilling.Workers.ProcessEvent`, 60 s limit; Paddle's client has 5 s to connect and 15 s per request). A notification that could not be stored is answered 503, so Paddle sends it again. Repeated or concurrent deliveries store one event, keep one job waiting and apply it once.

**A database of its own.** The backend runs against `stabileo_sandbox_<INST>`, created, migrated and seeded the first time, never the dev, test or shared staging database, on 127.0.0.1 only (`BIND=all` is refused).

**Rehearsal.** `make billing.sandbox.rehearsal` runs this whole procedure with fictitious credentials on this machine only: a stand-in for `security` on `PATH` (it checks `security` resolves to it, and that it was only read), a stand-in for Paddle's API on 127.0.0.1:4195, the backend on its own database, the bootstrap gate and then the real one taking its place. It checks the two-of-four check of today, partial, live-key and complete loads from bash and zsh, the doctor against a wrong secret, an http address and another host, bootstrap reaching nothing and holding the port against anything else, the takeover (the port answers only as the gates do meanwhile) and its refusal to replace a foreign process, the time to HTTP 200 of a signed notification with its event and job stored together, a repeated delivery, a notification that cannot be stored left unconfirmed and stored once on redelivery, unsigned and malformed requests, ports 4070 and 4071 never reached, loopback-only listening, the off file, logs without values, and every port free again at the end. It drops its database on exit.

**Tests.** `make billing.sandbox.gate.test` (gate, doctor, secrets in bash and zsh); `make billing.sandbox.migrations` (the credit migrations on throwaway databases).

## 12. Deploying the credit migrations

In two phases, with what each rollback keeps and loses: [credit-migrations.md](credit-migrations.md).
