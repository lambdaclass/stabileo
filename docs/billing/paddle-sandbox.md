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

The deploy workflow knows only `staging` and `production`, and both are shared. Sandbox needs none of them:

1. Run the stack on one machine: `make backend.run`, `make web.run` and `make admin.run`, with `BILLING_PROVIDER=paddle`, `PADDLE_ENVIRONMENT=sandbox` and the three sandbox secrets in the shell, never in a file in the repository.
2. Reach it from Paddle with a quick tunnel: `cloudflared tunnel --url http://localhost:<backend port>`. It needs no account and costs nothing. It prints a `https://<random>.trycloudflare.com` address that lasts while the command runs.
3. Point a notification destination of its own (§6) at `https://<random>.trycloudflare.com/api/v1/billing/webhooks/paddle`. Give the destination its own secret, and delete it when done. The address changes every time the tunnel starts.
4. Use Paddle's webhook simulator (Developer tools > Simulations) to send single events or whole scenarios, such as a renewal, a cancellation or a pause, to that destination.

The database is the machine's own (`stabileo_dev_<INST>`), so nothing reaches the shared staging. `make db.reset` starts it over.

## 12. Deploying the credit migrations in two phases

`ai_balances` goes from one row per account to one per account and mode. The unique index on `account_id` alone has to go, but code that still upserts on it must keep working while the new release starts. So the change ships in two releases:

| Release | Migrations | What runs |
|---|---|---|
| A | Everything before `…012615`: `mode` columns (default `live`), the `(account_id, mode)` unique index, lots, billing tables | The new code, writing only `live` rows while billing stays off. The old unique index is still there, so a rollback to the previous release is safe |
| B | `…012615_drop_ai_balances_account_index_phase_b` | The same code. Only now can a `test` row exist next to a `live` one |

To roll back:

- **Back to A (B's `down`):** deletes every `test`-mode allocation, lot, ledger entry and balance, and recreates the old index concurrently. Live data is untouched.
- **Back to before A:** after B is rolled back, the remaining `down` migrations drop the lots, the billing tables and the `mode` columns. Balances and entries stay as they were. `apps/stabileo_ai/test/stabileo_ai/upgrade_from_previous_schema_test.exs` runs this whole path on a database of its own, with positive, negative and zero balances, Stripe payments, staff grants and a request in flight.

Lots are created lazily. The first time a balance is locked after A, its positive amount becomes one `legacy` lot, so the migration itself moves no money.
