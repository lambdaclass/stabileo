# External systems register

One row per system that may hold personal data outside the application database. "Verified" means someone checked the system itself; the code alone never counts as verification. Fill in the blanks with evidence before stating anything to a requester.

| System | Role (to be confirmed) | Minimal data | What the code shows | Erasure action | Retention | Status |
|--------|------------------------|--------------|---------------------|----------------|-----------|--------|
| Hetzner (database host) | Processor | Everything in the database, backups if any | `infra/` provisions Postgres on the host; no backup job in the repository | Backups: let them expire; after any restore, `reconcile_after_restore` from the ledger before reopening (`restore.md`) | Unknown | Not verified: whether snapshots or backups exist, where and for how long, and whether they also copy the ledger's directory |
| Erasure ledger and its witness | Controller's own record | Reference, account id hash, stage, dates, decisions with internal ids | An operator creates them once with `privacy-ledger-setup.yml`; the service writes them | Never removed today | Not decided | Not verified: a copy of both outside the machine, kept apart from the database's |
| Caddy access logs, journald | Controller's own logs | IP, user agent, URL and time of every request | Caddy fronts the backend | Expire | Unknown | Not verified |
| Mailbox `contact@stabileo.com` | Mail provider as processor | Messages and addresses | — | Keep the request thread; delete what is not needed | Unknown | Not verified: monitoring of spam and quarantine, backup reader, alerts |
| Google sign-in | Independent controller | Google account, the sign-in event | OAuth with `openid email profile` | Nothing to delete on Stabileo's side; the person manages their Google account | Google's | — |
| Meta (pixel, Conversions API) | Joint controller for the pixel, per Meta's terms | Pages, events, hashed email and id, IP, user agent, `_fbp`, `_fbc` | Only with advertising consent | Request through Meta's channels; record the answer | Meta's | Not verified: contract version, whether a per-person deletion path exists |
| TikTok (pixel, Events API) | Joint controller, per TikTok's jurisdiction terms | Same, `_ttp`, `ttclid` | Only with advertising consent | Same | TikTok's | Not verified |
| X (pixel, Conversions API) | Independent controller for conversions, per X's terms | Same, `twclid` | Only with advertising consent | Same | X's | Not verified |
| Google Tag Manager, Analytics, Ads | To be confirmed | Pages and events sent by the browser | Only with advertising consent; the server keeps no record of browser sends | Delete by user id is not possible without one; record what was done | Google's | Not verified: GA4 retention setting, data processing terms |
| AI providers (legacy `ai-backend`) | Processor | The part of the model sent with a request | Adapters for Claude, OpenAI, DeepSeek, Mistral, Kimi and Gemini exist; which one production uses is a deploy setting | No server-side storage in the code | Provider's | Not verified: provider in production, its contract, retention and location |
| OpenRouter (Stabileo AI) | Processor, to be confirmed | The conversation and the part of the model sent with a request, under Stabileo's key; the account is not named | `ai_requests` keeps the generation ids until the erasure; off until `ai_service_enabled` | Ask OpenRouter and record the answer | Provider's | Not verified: contract, retention, the providers behind it and their location |
| Stripe (purchases of AI balance) | Independent controller for payments, to be confirmed | Address, amount, card data entered on Stripe's own page | `ai_payments` keeps Stripe's ids, never a card; off until `ai_purchases_enabled` | Task `payment_processor`: request the deletion Stripe allows and record its answer | Stripe's | Not verified: contract, retention |
| AI with the user's own key | The user's own relation with the provider | What the user sends | The browser calls the provider directly | Nothing on Stabileo's side | Provider's | — |
| Research downloads | Controller | Project content downloaded by an admin | Downloads are suspended (`research_downloads_enabled` off); earlier ones are in the audit log | Find and delete copies | — | Not verified: where earlier copies are |
| DB-IP geolocation database | Data source, no transfer | None leaves the server | Lookup in memory | — | — | — |

When a task is closed for any of these, record in it what was checked, when and the answer.
