# Paddle Billing notification examples

These files hold the example payloads from Paddle's webhook reference pages, one file per notification Stabileo handles:

- `https://developer.paddle.com/webhooks/transactions/transaction-<name>`
- `https://developer.paddle.com/webhooks/subscriptions/subscription-<name>`
- `https://developer.paddle.com/webhooks/adjustments/adjustment-<name>`

They were read on 2026-12-17. Three edits were made:

- The cardholder name is replaced.
- `image_url` is set to null.
- Checkout URLs point to `checkout.example.test`.

Everything else, including absent, null and optional fields, is as published. The tests read these files to check that the payload reader, the validation and the simulator agree with Paddle's shapes.
