# Ten-minute review demo (sandbox, synthetic data)

What a reviewer sees, step by step, with the figures to expect. Every figure here is asserted by
`backend/apps/stabileo_billing/test/stabileo_billing/review_demo_test.exs`, which runs the same
steps over the same endpoints; run it first if in doubt (`INST=<n> mix test <that file>`).

Nothing leaves the machine: the simulated payment provider, the simulated AI provider, no keys.

## Setup (once)

1. `BILLING_PROVIDER=simulated make backend.run`, `make web.run`, `make admin.run` on your instance.
2. Admin site: sign in as `admin@stabileo.com`, give yourself the `manager` billing role
   (`StabileoBilling.Release.grant_role/2`), Monetización > Política y accesos > on, with a reason.
3. App: create a new account (any synthetic email). In the AI panel choose the Stabileo service.

Credits are shown with four decimals here because AI steps cost fractions of a credit; the app
rounds what it shows.

## Steps

| # | Where | Action | Balance | Held | Consumed (this step) | Adjustment | AI steps charged (total) | Real AI requests |
|---|---|---|---|---|---|---|---|---|
| 0 | Admin > Monetización > Política | Recargas (`top_ups`) = `anyone`, with a reason: the lab policy, so step 8 can buy a pack while Stabileo+ credits are left (the sandbox default, `plan_exhausted`, would refuse it with `included_credits_left`) | — | — | — | — | — | — |
| 1 | App | Sign up | 0 | 0 | — | — | 0 | 0 |
| 2 | App > Planes | Buy Stabileo+ with card 4242 4242 4242 4242 | 1,000.0000 | 0 | — | +1,000 granted | 0 | 0 |
| 3 | App > Consumo | Price "Generar un modelo estructural" (239 credits, above the confirmation threshold), confirm and reserve | 1,000.0000 | 239 | — | — | 0 | 0 |
| 4 | App > Consumo | "Probar con créditos de prueba" (simulated AI, 3 steps): settled, the rest released | 997.8512 | 0 | 2.1488 (0.8055 + 0.7020 + 0.6413) | — | 3 | 0 |
| 5 | App > Consumo > Límites | "Máximo por operación" 100, then price "Generar un modelo estructural" again | 997.8512 | 0 | — | — | 3 | 0 |
| | | → refused: "per operation cap"; reserving anyway is 422 | | | | | | |
| 6 | App > Consumo | Price "Consulta en el chat" (10 credits), reserve, run it | 997.1951 | 0 | 0.6561 | — | 4 | 0 |
| 7 | Test only | Run the same reservation again, as a retry after a lost answer does (no UI control; a double click in the app sends one reservation) | 997.1951 | 0 | 0 (replayed) | — | 4 | 0 |
| 8 | App > Planes | Buy the 500-credit pack | 1,497.1951 | 0 | — | +500 granted | 4 | 0 |
| 9 | App > Cuenta | Cancel the subscription | 1,497.1951 | 0 | — | — | 4 | 0 |
| | | → "ends at the end of the period"; nothing taken now | | | | | | |
| 10 | Admin > Monetización > Transacciones | Refund the pack in full, with a reason | 997.1951 | 0 | — | −500 (refund, `lot_only`) | 4 | 0 |
| 11 | Test only | Buy the pack again with the simulator's `delivery: dropped`, so no notification arrives (no UI control) | 997.1951 | 0 | — | — | 4 | 0 |
| 12 | Admin > Monetización > Conciliación | "Conciliar ahora": the missing purchase is found and applied | 1,497.1951 | 0 | — | +500 granted | 4 | 0 |

At the end the account has 2 holds (both settled), 4 charged AI steps, and the ledger balances
(`conserved!/1` in the test). The admin's Reservas page shows each hold with its events; the
Ajustes page shows the refund; Eventos shows every notification, the recovered one included.

## What this does not show

- Real Paddle: payments, notifications and refunds come from the simulator (`docs/billing/paddle-sandbox.md` covers the real sandbox).
- The live AI proxy: the demo runs on the sandbox AI route; the live proxy does not apply spending control and is not changed.
- Prices, refund and chargeback policies for live: the sandbox policies apply (`refund_reach = lot_only`, `refund_expired = skip`, chargebacks take everything granted).

## The same circuit, in a browser

`scripts/billing-sandbox/fullstack/run.sh` starts the backend, the app and the admin site on instance 7's ports with a database of its own, and drives them with Playwright (`web/e2e-fullstack/billing.spec.ts`): buying Stabileo+, a declined card, a declined and recovered renewal, cancelling and restoring the renewal, two checkouts at once, the top-up rule, a refund in two parts from the admin site with the second answer lost, a purchase found by reconciliation, and bad, duplicate, late and reversed notifications. It needs PostgreSQL (`PGHOST`, `PGPORT`, `PGUSER`) and stops what it started. The payment provider is the simulator, so it says nothing about Paddle itself. CI does not run it.
