# Deploying the credit migrations in two phases

`ai_balances` goes from one row per account to one per account and mode. The unique index on `account_id` alone has to go, but code that still upserts on it must keep working while the new release starts. So the change ships in two releases:

| Release | Migrations | What runs |
|---|---|---|
| A (PR A) | `…210810`, `…210811`, `…012611`, `…012612`: `mode` columns (default `live`), the `(account_id, mode)` unique index, lots, allocations, waiting grants | The new code, writing only `live` rows. The old unique index is still there, so a rollback to the previous release is safe. Opening a `test` balance fails with a clear error |
| B (PR D) | `…012615_drop_ai_balances_account_index_phase_b` | The same code. Only now can a `test` row exist next to a `live` one, which billing (PR B1 onwards) needs |

The PRs stack A → D → B1 → B2 → C, because billing's tests need test balances. Deploying keeps its own order: release A first, and D only once A runs in production without errors.

To roll back:

- **Back to A (B's `down`):** deletes every `test`-mode waiting grant, allocation, lot, ledger entry and balance, and recreates the old index concurrently. Live data is untouched.
- **Back to before A:** after B is rolled back, the remaining `down` migrations drop the lots, waiting grants and the `mode` columns. Balances and entries stay as they were.
- **Tests:** each runs on a database of its own.
  - `apps/stabileo_ai/test/stabileo_ai/upgrade_from_previous_schema_test.exs` runs phase A and back, with positive, negative and zero balances, Stripe payments, staff grants and a request in flight.
  - `phase_b_rollback_test.exs` runs phase B and back.

Lots are created lazily. The first time a balance is locked after A, its positive amount becomes one `legacy` lot, so the migration itself moves no money.

## What rolling back phase B loses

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
