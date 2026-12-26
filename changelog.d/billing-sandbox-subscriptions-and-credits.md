### Added
#### Plans, credit packs and AI credits in lots, in sandbox only (2026-12-17)

A new backend app, `stabileo_billing`, sells plans and credit packs through a simulated provider or Paddle Sandbox; live billing is refused by this build. AI credits are kept in lots by origin and expiry, with a `live` mode the AI proxy spends and a `test` mode that sandbox payments fill and nothing real reads. Notifications are verified, stored once and applied idempotently; reconciliation applies what they miss. Staff with a billing role get a Monetización section in the admin, and the app gets a "Plan y créditos" dialog behind the `billing` build switch, off in production. See `specs/services/billing.md` and `docs/billing/paddle-sandbox.md`.
