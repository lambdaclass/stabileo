# Deploying the credit migrations in two phases

`ai_balances` goes from one row per account to one per account and mode. The unique index on `account_id` alone has to go, but code that still upserts on it must keep working while the new release starts. Both phases ship in the billing release. The deploy stops the service before it migrates, so no old code runs between them. The previous release cannot run on the new schema: `rollback.yml` refuses a code-only rollback across phase B, and with `rollback_db=true` the `down` migrations below run first.

| Phase | Migrations | What runs |
|---|---|---|
| A | `…051001`, `…051003`, `…051015`, `…051017`: `mode` columns (default `live`), the `(account_id, mode)` unique index, lots, allocations, waiting grants | The new code, writing only `live` rows. The old unique index is still there. Opening a `test` balance fails with a clear error |
| B | `…051021_drop_ai_balances_account_index_phase_b` | The same code. Only now can a `test` row exist next to a `live` one, which the sandbox needs |

Their versions come after every migration of the privacy release: the rollback playbook undoes what is newer than the previous release's last migration, and an older version would stay applied (`migrations/order_test.exs`).

To roll back:

- **Back to A (B's `down`):** deletes every `test`-mode waiting grant, allocation, lot, ledger entry and balance, and recreates the old index concurrently. Live data is untouched.
- **Back to before A:** after B is rolled back, the remaining `down` migrations drop the lots, waiting grants and the `mode` columns. Balances and entries stay as they were.
- **Tests:** `make billing.sandbox.migrations` (`scripts/billing-sandbox/migration-check.sh`) runs them on throwaway databases of this instance only (`stabileo_migcheck_*`): an empty database up, phase B down and up; then the schema before them with accounts holding positive, negative and zero balances, Stripe payments (paid and pending), a staff grant and a request in flight, through phase A, phase B, its rollback and phase B again. It checks, among 27 points, that live data is byte-identical through the rollback and the reapplication, that the previous release's insert works in phase A and fails after B, and that new accounts before and after B behave. `phase_a_new_accounts_test.exs` and `phase_b_new_accounts_test.exs` cover the guard and the concurrency of new accounts.

Lots are created lazily. The first time a balance is locked after A, its positive amount becomes one `legacy` lot, so the migration itself moves no money.

## What rolling back phase B loses

Phase B ships in its own PR, with its own review and its own authorization to deploy and to roll back.

Its rollback has to bring back the unique index on `ai_balances.account_id`. That index cannot hold a `test` balance next to a `live` one, so the rollback **deletes all sandbox credit history**:

- every `test` balance, ledger entry, lot, allocation and waiting grant.

It does not delete:

- billing rows (`billing_transactions`, `billing_adjustments`, `billing_subscriptions`, `billing_events`, issues), which keep their `test` mode as history; a transaction's link to a deleted lot is cleared;
- anything in `live`.

It writes one row in `ai_mode_resets` (`test`, the moment, `phase_b_rollback`). After that:

- sandbox transactions still say how many credits they granted, but the ledger behind them is gone;
- redoing phase B does not rebuild them: a sandbox transaction billed before the reset is never turned into credits again, whether it comes back by webhook, by reconciliation or by staff reprocessing it, and each raises one `test_history_reset` issue; restoring a chargeback of such a transaction is refused;
- new sandbox purchases after the reset grant as always.

So, before rolling phase B back with sandbox data worth keeping:

1. export it: `GET /api/v1/admin/billing/export?mode=test` and a `pg_dump` of the `ai_*` rows with `mode = 'test'`;
2. there is nothing to turn off afterwards: the reset keeps the earlier history from granting again.
