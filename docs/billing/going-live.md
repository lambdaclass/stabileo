# Going live with Paddle

What turns on real sales, in order, and how to go back. Every step before the last leaves sales closed. The sandbox is in `paddle-sandbox.md`, the credit rules in `sandbox-policies.md`, and refunds, watching and exposure in `refunds-and-risk.md`.

## What has to hold for a sale

All of these, each checked by the server:

1. A build with `live_allowed` (`backend/config/prod.exs`) and the production `billing` switch (`web/config/features.json`).
2. `DEPLOY_ENV=prod`, `BILLING_PROVIDER=paddle`, `PADDLE_ENVIRONMENT=live`, and a live API key, a live client token and the webhook secret. A missing or sandbox key leaves the provider off, and the admin says which.
3. `billing_enabled` on.
4. The price linked, and equal at Paddle: amount, currency, cycle, quantity 1, no trial, no country override, `tax_mode: external`, and the decided tax category.
5. `refund_reach` and `tax_category` decided for live.
6. New purchases `open`, or `staff` for an account with a billing role.

Paddle does not mark the webhook secret with its environment. The sandbox's secret in live refuses every notification with a 400: check the first one in Paddle's log.

## Order

1. Paddle approves the account and `stabileo.com`. Its default payment link is `https://stabileo.com/app`.
2. In Paddle live, the notification destination `https://stabileo.com/api/v1/billing/webhooks/paddle` with the events of `paddle-sandbox.md`, an API key with the permissions listed there, and a client token.
3. The variables and secrets on the production environment, then the deploy of the build of point 1. Sales start closed.
4. Give the first billing manager their role: `bin/stabileo eval 'StabileoBilling.Release.grant_role("<email>", "manager")'`.
5. Admin > Monetization, in live: decide the two rules, create the products and prices in the catalog (or link the ones made in Paddle's dashboard). The subscription is called `Stabileo+` in both, and its key here is `pro`, and turn plans on. They are visible from here, without a buy button.
6. New purchases to `staff`. A staff account buys, gets the credits, cancels, takes it back, opens the portal and is refunded. Reconciliation ends with no open issue.
7. New purchases to `open`.

Turning plans on changes the AI for everyone: each request on Stabileo's balance is bounded by it before being sent.

## Going back

- To stop selling: New purchases to `closed`. Subscribers keep renewing, canceling, their card, portal, refunds and credits.
- Never turn plans off or unset `BILLING_PROVIDER` while someone has a plan: they could not cancel in the app, and without the provider Paddle's notifications are refused until it returns (reconciliation then recovers them).
- A deploy of a build without `live_allowed` has that same effect. Roll the code back only to a build that keeps it.
- A leaked key: revoke it in Paddle, set the new one and deploy.
