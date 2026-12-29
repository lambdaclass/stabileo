# Billing

## Description

Plans, subscriptions, credit packs and the money behind them, run in sandbox only until live billing is approved. A new umbrella app, `stabileo_billing`, owns the catalog, the provider integrations, the notification store, fulfilment, reconciliation, metrics and the accountant's export. The credits themselves stay in `stabileo_ai`'s ledger (`specs/services/ai.md`): billing grants and takes back credits only through `StabileoAi.Ledger`, so there is one balance and one append-only history.

Every rule about what the person paid for lives in Stabileo. The provider is the source of truth for money and subscription state; Stabileo decides what a payment is worth in credits, when credits expire and what a refund does to them.

## Features

- **Providers.** A deployment runs one provider, named by `BILLING_PROVIDER`: `simulated` (moves no money) or `paddle` (Paddle Billing). Production (`DEPLOY_ENV=prod`) runs only live and live runs only there; keys and token must be of the environment named. Each provider implements `StabileoBilling.Provider` and speaks Paddle Billing's entity shape; another provider (Mercado Pago, for one) translates at its edge. Stripe keeps its own path in `stabileo_ai` (`StabileoAi.Payments`) unchanged
- **Modes.** Every billing row and every credit carries a mode: `test` for the simulator and Paddle Sandbox, `live` for real money. Test and live are never added together, in balances, lists, metrics or exports. The AI proxy reads only `live` credits, so a sandbox payment can never pay for a real AI request. `StabileoBilling.live_allowed?/0` is a compile-time `false`: no configuration can make this build charge a card
- **Sales.** `StabileoBilling.Sales` decides whether an account may start a purchase: `closed`, `staff` (a billing role) or `open`, per mode; live starts closed. It gates the checkout and a change of plan, never renewals, webhooks, reconciliation, refunds, cancellations, the payment method or the portal. The live rules nobody has decided (`refund_reach`, `tax_category`) also block it
- **The provider's price is checked** (`StabileoBilling.PriceCheck`) when staff link it and before every checkout: amount, currency, cycle, quantity, no trial and no country override; in live, also `tax_mode: external` (the offer says taxes are added) and the decided tax category. A difference refuses the sale with `409 billing_price_mismatch`
- **Catalog.** Products (`plan`, `credit_pack`) with entitlements, and versioned prices: currency, amount in the minor unit, interval, credits per period or purchase, and how those credits expire (`period_end`, `never`, `days:N`). A new price is a new version; a version is never edited. Withdrawing a version stops new sales; subscriptions stay on the version they were sold on until moved explicitly. Each version maps to the provider's price id per mode
- **Sandbox catalog** (illustrative, not a commercial decision): Free; Stabileo+ USD 20 a month with 1,000 credits per period; 500 credits for USD 10; 1,500 credits for USD 25
- **Credits.** One credit is one token of the AI balance (10,000 credit micros; `StabileoAi.Pricing`). Lots record where each credit came from (subscription, purchase, welcome, promo, admin, compensation, legacy), when it expires and what is left; allocations record which entry moved which lot. Spending takes the lots that expire first, then by origin. The policy is a setting (`ai_credit_policy`), with these provisional sandbox defaults: monthly credits expire at the end of their period and do not roll over; purchased credits do not expire and survive renewals; a refund takes credits back in proportion to the money returned, a chargeback all of them; an upgrade mid-period grants the prorated difference; there is no automatic top-up, no transfer between accounts and no conversion of credits into money
- **Checkout.** The browser asks for a price; the backend writes an order under a lock on the account, makes the provider's customer once, and opens a provider transaction with the order and account in `custom_data`. Paddle's overlay (Paddle.js) or the simulator's card form takes the payment. Two tabs or a double click get the same open order. The browser's return only asks the backend, which asks the provider
- **Fulfilment** (`StabileoBilling.Fulfillment`) is the only code that grants or takes back credits for money. A transaction grants only when `completed`, with a price of ours in its mode, a unit amount and currency equal to the version's, quantity one, and an owner that matches the order, the customer and any `account_id` in `custom_data`. Otherwise it is recorded and raised as an issue. Credits come from the price version, never from an amount: tax, discounts and the currency paid never change them. A renewal ends the previous period's credits when the new period starts
- **Notifications.** `POST /api/v1/billing/webhooks/:provider` verifies `Paddle-Signature` (`ts=…;h1=…`, HMAC-SHA256 of `ts:raw_body`, five seconds of tolerance, several `h1` during rotation), stores the event once by its id, answers 200 once stored, and applies it in its own transaction. One that cannot be applied yet (an adjustment before its transaction, a transaction before its customer) is retried by `StabileoBilling.Workers.ProcessEvent` with a growing wait, and past twelve attempts becomes an issue. A subscription snapshot older than the one kept is skipped
- **Reconciliation** (`StabileoBilling.Workers.Reconcile`, hourly, and from the admin): applies stuck events, asks about open orders, lists the provider's transactions of the last three days and applies any Stabileo never heard of, and re-reads live subscriptions; differences become issues
- **Expiry** (`StabileoBilling.Workers.ExpireCredits`, every 15 minutes, and on every request and grant): empties due lots with one `expiry` entry each. A lot that ran out while a request started before then is streaming is left for that request
- **The person** sees, behind the build switch `billing` (off in production), a dialog with the plans, their plan and status, the next renewal or end, credits by origin and next expirations, the history of credits and purchases with receipts, and can cancel at the period's end, take a cancellation back, change plan, update the payment method, open the provider's portal and buy packs. In test mode a banner says no real money moves, and the live AI balance is shown apart. Running out of credits only stops AI requests: the project, results and free features stay
- **Staff** with a billing role see the Monetización section of the admin: overview metrics, catalog, subscriptions, payments, refunds and chargebacks, credit grants, reconciliation, AI cost by operation, policy and access, the billing history, and, with the simulator, renewals, declines, recoveries and chargebacks. Every change carries a reason and an inline confirmation and is audit-logged
- **AI cost by operation.** `ai_requests` records the operation the browser names (`X-Stabileo-AI-Operation`, from an allowlist), the working session (`X-Stabileo-AI-Session`) and the retry number (`X-Stabileo-AI-Attempt`), never content. The report keeps reported, missing and estimated costs apart. Requests on a person's own key never reach Stabileo

## Data Model

| Table | Columns that matter | Ownership |
|-------|---------------------|-----------|
| `billing_products` | `key` (unique), `kind` (`plan`, `credit_pack`), `entitlements`, `is_active` | Global |
| `billing_prices` | `product_id`, `version` (unique per product), `currency`, `unit_amount` (minor unit), `interval`, `interval_count`, `credits`, `credit_expiry`, `region`, `is_active` | Global; immutable but for `is_active` |
| `billing_provider_prices` | `price_id`, `provider`, `mode`, `external_product_id`, `external_price_id` (unique per provider and mode) | Global |
| `billing_customers` | `account_id`, `provider`, `mode`, `external_id` | One per account, provider and mode |
| `billing_subscriptions` | `account_id`, `provider`, `mode`, `external_id`, `price_id`, `status` (`trialing`, `active`, `past_due`, `paused`, `canceled`), period, `cancel_at_period_end`, `scheduled_change`, `canceled_at`, `provider_updated_at` | `account_id` from the customer or the order, never from the notification alone |
| `billing_orders` | `account_id`, `kind`, `price_id`, `status` (`open`, `completed`, `failed`, `expired`, `canceled`), `external_id` | Written from the session before the checkout |
| `billing_refund_requests` | `transaction_id`, `admin_id`, `type`, `amount`, `reason`, `status` (`requested`, `sent`, `uncertain`, `failed`, `confirmed`, `not_sent`), `adjustment_external_id`, `error`, settlement | One open (`requested` or `uncertain`) per transaction: partial unique index `billing_refund_requests_one_open_index`, test in `refund_requests_test.exs` |
| `billing_transactions` | `external_id`, `kind`, `status`, `currency`, `subtotal`, `discount`, `tax`, `total`, `fee`, `earnings`, `payout_*`, `refunded_amount`, `country`, `invoice_number`, period, `credits_granted_micros`, `credits_reversed_micros`, `lot_id` | Resolved by order, subscription or customer |
| `billing_adjustments` | `transaction_id`, `external_id`, `action`, `type`, `status`, `amount`, `tax`, `credits_reversed_micros`, `applied_at` | Its transaction's account |
| `billing_events` | `provider`, `mode`, `external_id` (the event id), `event_type`, `occurred_at`, `payload`, `status`, `attempts`, `deliveries` | — |
| `billing_issues` | `kind`, `entity_type`, `external_id`, `details`, `status`, `resolution_note`, `resolved_by_id` | At most one open per kind and id |
| `billing_simulated_entities`, `billing_simulated_deliveries` | The simulator's own records and held notifications | Simulator only |
| `ai_balances` | gains `mode`; unique on `(account_id, mode)` | |
| `ai_ledger_entries` | gains `mode` and kinds `promo_grant`, `compensation`, `expiry`, `chargeback` | |
| `ai_credit_lots` | `account_id`, `mode`, `origin`, `granted_micros`, `remaining_micros`, `expires_at`, `source_type`/`source_id` (unique per mode), `ledger_entry_id` | Changed only under the balance lock |
| `ai_credit_allocations` | `ledger_entry_id`, `lot_id`, `amount_micros` | Append-only |
| `ai_requests` | gains `operation`, `work_session_id`, `attempt` | |
| `admin_allowed_emails` | gains `billing_role` (`viewer`, `manager`) | |

## Endpoints

Product: `/api/v1/billing`. `config` and `catalog` need no session; the rest are behind `StabileoAuth.Plugs.Authenticate`.

| Method | Path | Permission | Success | Errors |
|--------|------|------------|---------|--------|
| `GET` | `/config` | none | `200 {data}`: `enabled`, `mode`, `sandbox`, `on_sale` (anyone may buy), `client` (provider, environment, client token) | — |
| `GET` | `/catalog` | none | `200 {data: {mode, products}}`, each with its current price | 403 `billing_disabled` |
| `GET` | `/account` | owner | `200 {data}`: plan, subscription, credits by origin and expirations, live credits in test mode, entitlements, `can_buy` | 401, 403 |
| `GET` | `/account/credits`, `/account/transactions`, `/account/orders` | owner | `200 {data, meta}` in the deployment's mode | 401, 403 |
| `POST` | `/checkout` | owner | `201 {data: {order, client}}`; body `price_id` | 401, 403, 404, 409 `billing_already_subscribed` / `billing_plan_required` / `billing_sales_closed` / `billing_policy_undecided` / `billing_price_mismatch`, 422, 429, 502, 503 |
| `POST` | `/orders/:id/refresh` | owner | `200 {data}`: the order after asking the provider | 401, 403, 404 |
| `POST` | `/subscription/cancel`, `/subscription/reactivate`, `/subscription/change` | owner | `200 {data}`: the subscription as the provider answered | 401, 403, 404 `billing_no_subscription`, 422 |
| `POST` | `/subscription/payment-method` | owner | `200 {data}`: transaction for Paddle.js | 401, 403, 404 |
| `GET` | `/portal`, `/transactions/:id/receipt` | owner | `200 {data: {url}}` | 401, 403, 404 |
| `POST` | `/simulator/orders/:id/pay` | owner, simulator only | `200 {data}` | 401, 402, 404 `billing_simulator_unavailable`, 422 |
| `POST` | `/webhooks/:provider` | provider signature over the raw body | `200 {received, status}` once stored | 400 bad signature or payload, 404, 503 not configured |

Admin: `/api/v1/admin/billing`, behind `StabileoAuth.Plugs.Authenticate, app: "admin"` and `StabileoBilling.Plugs.Finance`.

| Method | Path | Permission | Success |
|--------|------|------------|---------|
| `GET` | `/overview`, `/products`, `/subscriptions`, `/transactions`, `/adjustments`, `/orders`, `/events`, `/refund-requests`, `/accounts/:id/ledger`, `/issues`, `/issues/:id/evidence`, `/metrics`, `/ai-costs`, `/export`, `/audit`, `/access` | `viewer` | `200 {data}` or `{data, meta}`; `/export` is `text/csv` |
| `PUT` | `/enabled`, `/sales` (`state`, `mode`), `/policy`, `/access/:email` | `manager` | `200 {data}` |
| `POST` | `/products`, `/products/:id/prices`, `/prices/:id/activate`, `/prices/:id/withdraw`, `/prices/:id/link`, `/prices/:id/push`, `/subscriptions/:id/cancel`, `/transactions/:id/refunds`, `/refund-requests/:id/settle`, `/issues/:id/resolve`, `/issues/:id/close-verified`, `/events/:id/retry`, `/grants`, `/reconcile`, `/simulator/:action/:id`, `/simulator/flush` | `manager` | `200`, `201` or `202 {data}` |

- Every admin change needs `reason` (three characters or more), kept in `admin_actions`
- Lists take `mode` (default: the deployment's), `status`, `search` (email), `limit`, `offset`; `/metrics`, `/ai-costs` and `/export` take `from` and `to` as dates, `to` inclusive, at most 400 days
- 403 `finance_forbidden` for an admin without the role needed; 401 for a product token or none

## Permissions

| Permission | Scope | Grants |
|------------|-------|--------|
| `billing_role = viewer` | all | Reading money: lists, metrics, AI costs, export, audit |
| `billing_role = manager` | all | Also prices, refunds, cancellations, grants, policy, the billing switch and who has a role |

The role sits on the admin's allowlist row and is read on every request. A manager cannot change their own role. The first manager is given with `bin/stabileo eval 'StabileoBilling.Release.grant_role("you@lambdaclass.com", "manager")'`; the dev seeds give `admin@stabileo.com` the role.

## Concurrency Invariants and Idempotency

- `billing_events`: one row per provider, mode and event id (unique index); a repeated delivery increments `deliveries` and applies nothing. Applying locks the event row. Test: six processes applying one event grant once
- `billing_transactions`: one per provider, mode and id (unique); applying inserts with `ON CONFLICT DO NOTHING` and locks the row
- `ai_credit_lots`: one per mode, `source_type` and `source_id` (partial unique index): a pack's transaction or a subscription's period grants once, whichever notification or caller comes first. All lot changes happen under the account's `ai_balances` row lock
- `ai_ledger_entries`: one entry per source, external id and kind (existing index), so one refund per adjustment and one expiry per lot
- `billing_orders`: opened under a transaction-scoped advisory lock on the account; an open order for the same price younger than 30 minutes is reused. A new checkout for a plan first cancels the account's other unpaid plan checkouts at the provider, and is refused if one was already paid. Test: four concurrent checkouts open one order
- `billing_subscriptions`: a snapshot is applied only if `updated_at` is not older than the one kept; two live subscriptions for one account are both kept (the provider is the truth); under the account's billing lock the older active one stays, the other is raised as `duplicate_subscription` and canceled at once at the provider by `Workers.CancelDuplicate`, and staff refund its payment
- `billing_refund_requests`: a refund staff ask for is written, under a lock on the transaction and audit-logged (`billing.refund_request`), before the provider is called outside any database transaction. The answer settles it (`billing.refund_result`): `sent`; `failed` on a refusal (4xx other than 408 and 429, or 429); `uncertain` on a timeout, a lost answer or a 5xx, answered `502 billing_refund_uncertain`, never a success. A `requested` row older than 120 s (a process that died) counts as uncertain. While one is open, another refund of the transaction answers `409 billing_refund_in_flight` without calling the provider. The provider's refund adjustment confirms it, matched by id or, after a lost answer, by type and amount; staff who checked the provider and found nothing settle it `not_sent` with a reason (`billing.refund_settle`). A full refund is refused while part is refunded or pending, and a partial one counts pending adjustments and sent requests. Tests: `refund_requests_test.exs` against a remote double that counts refunds; two tabs at once in `real_concurrency_test.exs`
- `billing_issues`: at most one open per kind and id (partial unique index); `Issues.open/7` inserts with `ON CONFLICT DO NOTHING`
- `billing_customers`, `billing_provider_prices`, `billing_products`, `billing_prices`: unique indexes as listed; no other invariant

- Periods: a subscription period's credits are one lot keyed `provider:subscription:start:end` (unix seconds), plus one lot per plan change (`…:change:<transaction>`). A period ends only the lots of periods that started before it. A renewal that arrives late, for a period that a later known period has replaced, ends at once: it never ends later credits, and its own are never usable. Test: all 120 orders of five deliveries end in the same state
- Plan changes: the period is owed the largest of what each prefix of its changes gives, assuming the plan it ends on runs to the period's end, and never less than its first plan. This total does not depend on the order the changes are applied in; a change before its period's own transaction waits
- Reconciliation: `billing_sync_cursors`, one per provider, mode and resource (unique). A cursor moves only after its page is applied and is complete only when the provider said there is no more. A step that fails twice in a row without progress opens `reconciliation_stalled`, which closes itself once the step completes

## Validation before crediting

`StabileoBilling.Validation` decides a transaction's kind from its origin and allows exactly one item structure for each:

| Origin | Kind | Items | Also |
|---|---|---|---|
| `web`/`api`, with a subscription or an order for a plan | `subscription_first` | one recurring plan version, quantity 1, its unit price and currency | Stabileo's order for that price; a period of about the price's interval |
| `web`/`api`, neither | `credit_pack` | one pack version, quantity 1, its unit price and currency | Stabileo's order for that price |
| `subscription_recurring` | `subscription_renewal` | one recurring plan version, quantity 1, its unit price and currency | a known subscription of the same account; a period |
| `subscription_update` | `subscription_change` | the plan version among them; with several, the subscription's own | a period |
| `subscription_payment_method_change` | `payment_method` | any | never credits |
| anything else | `other` | | never credits; `unexpected_transaction` |

Selling a pack is decided by `StabileoBilling.Eligibility` (the `top_ups` policy; sandbox default `plan_exhausted`: a live Stabileo+ whose included credits ran out, see `docs/billing/sandbox-policies.md`). Checkout refuses with `409 billing_plan_required` or `409 billing_top_up_not_allowed {"details": {"reason": "included_credits_left"}}`, and `GET /account` carries `top_up` (`allowed`, `reason`, `rule`, `quota`, `pending_decisions`). A paid pack is granted whatever the rule says by then.

A mismatch opens an issue and grants nothing: `unknown_price`, `amount_mismatch`, `currency_mismatch`, `order_mismatch`, `owner_mismatch`, `ambiguous_items`, `period_mismatch` or `unexpected_transaction`. If a completed transaction is missing a field that decides credits, it is read again from the provider. After the retries it opens `incomplete_transaction`. Nothing is guessed.

Before a transaction is completed it grants nothing, and what it lacks is expected: a missing subscription id or period, and `unexpected_transaction`, `order_mismatch`, `ambiguous_items` or `period_mismatch`, are recorded as pending without an issue, because a later version can resolve them. `unknown_price`, `amount_mismatch`, `currency_mismatch` and `owner_mismatch` are raised at any status.

Paddle's `updated_at` orders a transaction's versions. At the same instant the version that went further wins (`draft` < `ready` < `billed`, `past_due` < `paid` < `completed`, `canceled`), one without the subscription id never replaces one with it, and two different final states open `version_conflict`.

An event that still cannot be applied after its 12 attempts opens one of three issues, none of which grants anything: `unmatched_event` when nothing local corresponds to the transaction (no order, customer or subscription: a simulator event or a purchase outside Stabileo), `event_failed` when a dependency never arrived or applying failed, and `incomplete_transaction`. Each carries what was known, what it waited for and how to recover. `POST /events/:id/retry` (`manager`) applies the event once more: the request is audit-logged (`billing.event_retry`) before it runs, and applying is idempotent. A `txn_` prefix authorizes nothing.

An issue is closed automatically never. One case can be closed on evidence, by staff: an `unexpected_transaction` read as a credit pack while a Stabileo+ purchase was in progress (from before the pending verdicts), whose transaction is now a completed `subscription_first` of the same plan, linked to Stabileo's completed subscription order, granted once for its period, with no other open issue on it. `GET /issues/:id/evidence` (`viewer`) lists each check and changes nothing; `POST /issues/:id/close-verified` (`manager`) reads the evidence again under a lock on the issue and closes it only if every check holds, audit-logged (`billing.issue_close_verified`) with the checks; otherwise `422 {"issue": ["is not provably superseded"]}`.

## Spending control

See `docs/billing/spend-control.md`.

- Quotes (`ai_spend_quotes`): the server's price for one operation; a reservation names a quote, never an amount, and a quote is used once. No concurrency invariant of its own: used-once is checked under the account's balance lock.
- Holds (`ai_credit_holds`): one per account, mode and idempotency key (unique index), found by that key (`GET /spend/reservations?idempotency_key=`) so an uncertain intent is looked up before it is retried; reservations are serialized on the balance row lock. Test: five concurrent reservations with one key make one hold; twelve against credits for ten make ten.
- Hold events (`ai_credit_hold_events`): every transition; one `consumed` event per hold and step key (partial unique index), so a step is charged once. Test: a second consumed event for a step key is refused by the index; a replayed step charges nothing.
- Mode resets (`ai_mode_resets`): written by phase B's rollback; billing records from before it never grant again. None.
- The sandbox AI route (`POST /sandbox/ai/chat/completions`) charges steps against a hold with a simulated provider; a step's operation must be one its quote `covers` (`Estimates.requests/1`, one table for server, browser and tests); see `docs/billing/spend-control.md`.
- Limits (`ai_spend_limits`): one row per account and mode (unique index).
- Writes only in the sandbox (`test` mode).

## Non-functional Requirements

- Secrets are read only in `config/runtime.exs` and reach the server through the deploy (`infra/ansible/vars.yml`, `.github/workflows/deploy.yml`, `docs/DEPLOY.md`): `BILLING_PROVIDER`, `BILLING_SIMULATOR_SECRET`, `PADDLE_ENVIRONMENT`, `PADDLE_API_KEY`, `PADDLE_CLIENT_TOKEN`, `PADDLE_WEBHOOK_SECRET`. A sandbox key must start with `pdl_sdbx_apikey_`, the client token with `test_`; anything else leaves Paddle unconfigured
- Nothing the browser sends decides a payment or an amount of credits
- Amounts are integers in the minor unit; credits are integers in credit micros. No float touches money
- No prompt, answer, model or drawing is stored for the AI cost report
- The billing UI is pruned from production builds while the `billing` switch is off there
- Live isolation: `StabileoBilling.live_allowed?/0` is fixed at compile time. While it is false, every staff change to live billing data is refused with `403 billing_live_locked` before anything is written: grants, credit policy, refunds, cancellations, price links and pushes. Reads are not refused. A change that names no mode goes to `test`. The credit policy is stored per mode. The AI admin's own grant still writes live balances, as it did before billing

## Dependencies

| Dependency | Purpose |
|------------|---------|
| `stabileo_ai` | The ledger, credit lots and policy |
| `stabileo_auth` | Authentication, admin audit, the allowlist row that carries the billing role |
| Oban (in `stabileo_marketing`) | `ProcessEvent`, `Reconcile`, `ExpireCredits` on queue `billing` |
| Paddle Billing API v1 and Paddle.js v2 | The sandbox provider |

## Metrics

All per mode and period `[from, to)`, money by currency in the minor unit, never converted.

| Metric | Definition |
|--------|------------|
| MRR | Sum over subscriptions `active` or `past_due` started by `to` of their version's amount per month (a yearly price divided by 12) |
| ARR | MRR × 12 |
| Active paying users | Distinct accounts with such a subscription |
| New subscribers | Subscriptions whose `started_at` falls in the period |
| Cancellations | Subscriptions whose `canceled_at` falls in the period |
| Churn | Cancellations ÷ subscriptions live at `from` |
| Free → paid conversion | Accounts created in the period with a completed transaction before `to` ÷ accounts created in the period |
| ARPU | Subscription sales without tax ÷ active paying users |
| Billed | Sum of `total` of completed transactions billed in the period (with tax) |
| Sales | Billed minus tax |
| Taxes | Sum of `tax`, as the provider reported it |
| Fees | Sum of `fee`, as the provider reported it |
| Net of fees | Sum of `earnings`, as the provider reported it |
| Top-up revenue | Sales of `credit_pack` transactions |
| Refunds, chargebacks | Approved adjustments of that action in the period, count and amount |
| Failed payments | `transaction.payment_failed` notifications received in the period |
| Settled | Not computed: needs Paddle's payouts report |
| Real AI cost | Sum of `provider_cost_micros` of all AI requests in the period (always real money) |
| Estimated cost of credits used | Credits used in the mode × 100 ÷ (100 + markup) |
| Estimated contribution margin | Net of fees (USD) minus the estimated cost of credits used, same mode |
| Credits granted, used, expired | Ledger sums by kind in the mode |
| Use per account | Credits used per account in the period: average, p50, p90, p99 (nearest rank) |

## Test Scenarios

Round 2 adds:

- `temporal_order_test.exs`: late renewals, every order of five deliveries, concurrent deliveries, plan changes in both orders, cancel, pause and resume as Paddle sends them.
- `paddle_fixtures_test.exs`: Paddle's own example notifications, and the simulator's fields checked against them.
- `reconcile_test.exs`: outages of 1, 3, 7 and 30 days, the page cap, 503s, empty pages, 429 with Retry-After, refunds found in the log.
- `refunds_test.exs`: successive partials, rounding, over-refunds, spent and expired credits, chargeback then reversal, refund and chargeback together, debt.
- `random_deliveries_test.exs`: random lifetimes against an independent reference.
- `live_isolation_test.exs`.
- `stabileo_ai/upgrade_from_previous_schema_test.exs`.

`apps/stabileo_billing/test/stabileo_billing/simulated_flows_test.exs`, `paddle_contract_test.exs`, the controller tests, and `apps/stabileo_ai/test/stabileo_ai/credit_lots_invariants_test.exs` (model-based) cover: a free account; buying Stabileo+; the period's grant; spending in order; a pack; running out; renewal without rollover; a declined card; a declined renewal and its recovery; cancel and take back; partial and full refunds; a refund after spending; a chargeback on a pack half spent and its reversal; duplicate and reversed notifications; a held notification and the browser's return; a payment never notified found by reconciliation; a crash between the payment and the credit; one event applied by six processes; four checkouts at once; a plan change mid-period; sandbox credits never reaching the AI proxy; bad and old signatures; Paddle's request shapes; price, amount, currency and owner checks; stale snapshots; adjustments before their transaction.

## Phases

1. Credits in lots with modes; billing core with the simulator and Paddle Sandbox; product and admin UI behind `billing`. Built
2. Paddle Sandbox with real sandbox credentials, the webhook simulator and the test cards. Configuration ready (`docs/billing/paddle-sandbox.md`); not run against Paddle yet
3. Live: approve the commercial terms, legal pages and taxes; flip `live_allowed` and the production `billing` switch; production provider configuration (`docs/billing/going-live.md`)
4. Mercado Pago, annual plans, teams, discounts, regional prices: the data model admits them; not built

## Open Questions

- Commercial: prices, credits per plan, what a credit buys (markup and credit value), expiry of purchased credits, welcome credits, packs without a plan
- Whether the AI panel should say "créditos" instead of "tokens" (the panel belongs to the AI chain)
- Refund and chargeback policy. Three things are open, each with a working default and a policy switch:
  - **Where a refund takes credits from** (`refund_reach`):
    - `lot_then_balance` (default) also takes from later purchases and can leave a debt that the next purchase pays.
    - `lot_only` takes only what is left of the refunded purchase, so spent credits are lost to Stabileo.
  - **Credits that expired unused** (`refund_expired`):
    - `skip` (default) leaves them out of what a refund takes back.
    - `include` takes them from what is left, and can leave a debt.
  - **A reversed chargeback** opens `chargeback_reversed` and restores nothing by itself. Staff decide whether to grant the credits back.
- A paused subscription keeps the current period's credits until their end. Ending them at the pause is not built.
- Taxes and invoices in Argentina (ARCA) are outside this service

## Erased accounts

- Restricting an account for an erasure leaves one `CloseErased` job per live subscription and unpaid checkout, committed with the restriction and carrying only the provider's ids. Executing the erasure repeats it, deletes the account's billing and credit rows, and unlinks payments, adjustments and issues.
- The job counts as done a subscription already canceled, unknown to the provider or set to end by itself. After 20 attempts it opens `erased_account_not_closed`. A checkout paid meanwhile has its subscription ended and opens `erased_account_payment`.
- A later notification about an erased account is recognized by the account id in its `custom_data`, or by an unlinked payment of the same subscription. A payment is recorded without owner or credits and opens `erased_account_payment`; a live subscription is not saved and is ended.
- The privacy request's `payment_processor` task keeps the customer ids at the provider and cannot be closed while one of those jobs is waiting.
- Refunding is never automatic: staff decide, from the payment, which can still be refunded without its owner.
- Every one of these transactions locks the account row before any billing row (`StabileoRepo.AccountLock`).
