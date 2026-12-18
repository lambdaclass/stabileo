# Paddle Sandbox

How to connect a test deployment to Paddle Billing's sandbox without sharing any secret. Everything here is sandbox: this build refuses live keys (`StabileoBilling.live_allowed?/0` is false). Facts checked on 2026-12-17 against developer.paddle.com.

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
| `customer_portal_session.write` | "Facturación y comprobantes" |
| `transaction.write` | Checkouts, payment method updates, reading transactions and invoices (includes read) |
| `subscription.write` | Cancel, take back a cancellation, change plan (includes read) |
| `adjustment.write` | Refunds from the admin (includes read) |
| `product.write`, `price.write` | Only if the admin creates the catalog; otherwise `product.read`, `price.read` |
| `notification.read` | Reconciliation: replaying `GET /events` after a delivery was missed |
| `notification_simulation.write` | Only to run Paddle's webhook simulator from the API |

The key must start with `pdl_sdbx_apikey_`.

## 5. Client-side token

Developer tools > Authentication > Client-side tokens > New. It starts with `test_`. It is public by design: it only opens checkouts.

## 6. Notification destination

Developer tools > Notifications > New destination:

- URL: `https://<api-host>/api/v1/billing/webhooks/paddle`
- Type: webhook; API version 1
- Events: `transaction.paid`, `transaction.completed`, `transaction.payment_failed`, `transaction.past_due`, `transaction.canceled`, `subscription.created`, `subscription.activated`, `subscription.updated`, `subscription.canceled`, `subscription.past_due`, `subscription.paused`, `subscription.resumed`, `adjustment.created`, `adjustment.updated`

Copy the destination's secret key (`pdl_ntfset_…`). Sandbox retries three times within about two minutes. Reconciliation covers what it misses: every hour it replays Paddle's event log (kept 90 days) from where it last stopped, then sweeps transactions updated since its watermark. A run stopped by a rate limit, an error or its page cap is never taken as complete. The admin's Reconciliation page shows where each step stands.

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

The deploy workflow knows only `staging` and `production`, and both are shared. Sandbox needs none of them, and needs nothing on the internet except one door for Paddle's notifications. Nothing below is running yet. It waits for the credentials and an explicit go-ahead.

**Secrets on this machine.** GitHub Environments secrets exist only inside Actions runs; a local terminal never sees them. The three sandbox values are kept once in the macOS Keychain (service `stabileo-paddle-sandbox`, one item per name), typed at `security`'s own prompt so they never touch the shell history or a file in the repository:

```
security add-generic-password -U -s stabileo-paddle-sandbox -a PADDLE_API_KEY -w
security add-generic-password -U -s stabileo-paddle-sandbox -a PADDLE_CLIENT_TOKEN -w
security add-generic-password -U -s stabileo-paddle-sandbox -a PADDLE_WEBHOOK_SECRET -w
```

`source scripts/billing-sandbox/secrets.sh` exports them to the current shell without printing them, and refuses any value that is not a sandbox one (`pdl_sdbx_apikey_`, `test_`, `pdl_ntfset_`).

**A database of its own.** `make billing.sandbox.backend` runs this checkout's backend with `BILLING_PROVIDER=paddle` against `stabileo_sandbox_<INST>`. It creates, migrates and seeds that database the first time. It never uses the dev, test or shared staging database. It listens on 127.0.0.1 only, and refuses `BIND=all`.

**Only the webhook reachable.** `make billing.sandbox.gate` starts `scripts/billing-sandbox/webhook-gate.mjs` on 127.0.0.1:4190. It is the only thing a tunnel may point at. It answers:

| Request | Answer | Reaches the backend |
|---|---|---|
| `POST /api/v1/billing/webhooks/paddle`, JSON, valid `Paddle-Signature` over the raw body, timestamp within 5 s | the backend's answer | yes, byte for byte, with only the signature header |
| Any other path, a query string, another method, another content type | 404 / 405 / 415 | no |
| Missing, wrong or stale signature | 401 | no |
| Over 256 KiB, or over 120 a minute | 413 / 429 | no |
| While `~/.config/stabileo/paddle-gate.off` exists | 503 | no |

- **Logs:** one line per request (time, status, outcome, event type and id), never a body, a header or a secret.
- **Turning it off:** `touch ~/.config/stabileo/paddle-gate.off` closes the door at once; Ctrl-C stops it.
- **Tests:** `make billing.sandbox.gate.test`.

**The tunnel, when authorized.** `brew install cloudflared`, then `cloudflared tunnel --url http://127.0.0.1:4190`. Point a notification destination of its own (§6) at `https://<random>.trycloudflare.com/api/v1/billing/webhooks/paddle`, with its own secret, and delete it when done. Never point a tunnel at the backend's port.

Paddle's webhook simulator (Developer tools > Simulations) then sends single events or whole scenarios to that destination.

## 12. Deploying the credit migrations in two phases

`ai_balances` goes from one row per account to one per account and mode. The unique index on `account_id` alone has to go, but code that still upserts on it must keep working while the new release starts. So the change ships in two releases:

| Release | Migrations | What runs |
|---|---|---|
| A | Everything before `…012615`: `mode` columns (default `live`), the `(account_id, mode)` unique index, lots, billing tables | The new code, writing only `live` rows while billing stays off. The old unique index is still there, so a rollback to the previous release is safe |
| B | `…012615_drop_ai_balances_account_index_phase_b` | The same code. Only now can a `test` row exist next to a `live` one |

To roll back:

- **Back to A (B's `down`):** deletes every `test`-mode waiting grant, allocation, lot, ledger entry and balance, and recreates the old index concurrently. Live data is untouched.
- **Back to before A:** after B is rolled back, the remaining `down` migrations drop the lots, the billing tables and the `mode` columns. Balances and entries stay as they were. `apps/stabileo_ai/test/stabileo_ai/upgrade_from_previous_schema_test.exs` runs this whole path on a database of its own, with positive, negative and zero balances, Stripe payments, staff grants and a request in flight.

Lots are created lazily. The first time a balance is locked after A, its positive amount becomes one `legacy` lot, so the migration itself moves no money.

### What rolling back phase B loses

Phase B ships in its own PR, with its own review and its own authorization to deploy and to roll back.

Its rollback has to bring back the unique index on `ai_balances.account_id`. That index cannot hold a `test` balance next to a `live` one, so the rollback **deletes all sandbox credit history**:

- every `test` balance, ledger entry, lot, allocation and waiting grant.

It does not delete:

- billing rows (`billing_transactions`, `billing_adjustments`, `billing_subscriptions`, `billing_events`, issues), which keep their `test` mode;
- anything in `live`.

After that rollback:

- sandbox transactions still say how many credits they granted, but the ledger behind them is gone;
- redoing phase B does not rebuild them;
- reprocessing a stored sandbox event grants again, because the grant's lot no longer exists to stop it.

So, before rolling phase B back with sandbox data worth keeping:

1. export it: `GET /api/v1/admin/billing/export?mode=test` and a `pg_dump` of the `ai_*` rows with `mode = 'test'`;
2. after rolling back, turn billing off (`billing_enabled`), so nothing reprocesses sandbox events against an empty ledger.
