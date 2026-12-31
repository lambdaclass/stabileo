# AI

## Description

Stabileo AI as a service: a signed-in person uses the assistant without an API key of their own, and pays for what they use from a prepaid balance. The backend is a metered proxy to OpenRouter. The browser sends a chat completion request to the backend, the backend adds Stabileo's OpenRouter key, forwards it, relays the answer and charges the account for what OpenRouter says the request cost, in tokens of balance. Lives in a new app, `stabileo_ai`; schemas in `stabileo_repo`.

The backend never reads a model's structure. Prompts, tools and the validation of what the assistant proposes stay in the browser (`web/src/lib/ai`), as they are today. Running the assistant on one's own key stays, free, and never touches the backend.

The person buys balance by card. Stripe is the first payment source, behind an interface, and a deployment selects its source by configuration. 
A person who would rather pay a provider directly can also connect an OpenRouter account with a login, in place of pasting a key. That part is browser only. Logging in with a Claude or ChatGPT account is not part of this: Anthropic does not allow it in third-party apps, and OpenAI offers it to approved partners only (see External Facts).

This spec covers the whole feature: the proxy, the ledger and the balance, buying balance, and connecting OpenRouter.

## Features

- Built wherever accounts are built (`accounts` in `web/config/features.json`), and switched on per deployment by the runtime flag `ai_service_enabled` (`system_settings`, toggled from the admin site, off by default). A deployment without an OpenRouter key does not offer it. `/config` reports `ai_service_enabled`, `GET /account` whether the key is set and the model in use, and the browser offers Stabileo AI only when the account flags (`user_login_enabled`, `google_login`) allow signing in. A second build flag was left out: the service cannot exist without accounts, and the per-deployment switch is the runtime one
- One upstream, OpenRouter, and one key (`OPENROUTER_API_KEY`). The service runs on one model at a time, from a fixed list of OpenRouter ids (`StabileoAi.Models`: `anthropic/claude-opus-5.5`, `anthropic/claude-sonnet-5.5`, `anthropic/claude-haiku-5.5`, `openai/gpt-6-astra`): the one staff chose from the admin site (`ai_model` in `system_settings`), else Claude Opus 5.5. A request may name any listed model and is sent on the chosen one, so the person never picks it and a change takes effect on the next request. The browser's provider choice gains an entry, `stabileo`, beside the own-key ones
- Pass-through: the browser's OpenRouter adapter (`providers/openai.ts`, the one the connect option uses) points its SDK at the backend (`baseURL`) and sends the account's access token as the bearer token. The request and response bodies are OpenRouter's own (OpenAI's chat completions format), so images and tools need nothing new on the backend
- Cost and usage are read from OpenRouter's answer: `usage` in the body, or when streamed in the last chunk before `[DONE]`. `usage.cost` is the request's cost in dollars; the token counts are kept for the admin totals. OpenRouter sends both on every answer, with nothing to ask for. An answer can carry an `error` on a 200, streamed or whole; such a request is closed as `failed`
- The backend checks each request before forwarding it: a model on the list, an output-token limit at or under the cap, a body at or under the size cap, and no field outside an allowlist (so no routing options, plugins, server-side tools or other features priced differently)
- Balance in micro-dollars (integer, 1 USD = 1,000,000), shown to the person in dollars. Every change is one row in an append-only ledger with a kind: `signup_grant`, `admin_grant`, `usage`, `refund`, and later `purchase` and `subscription_grant`. A subscription is one more source of grants, so it needs no new model
- The balance is shown in tokens: one token is one cent paid (10,000 micro-dollars). A request takes what OpenRouter charged plus a markup (`ai_markup_percent` in `system_settings`, 0 to 500, written as 50 by its migration and by the seeds and read as 50 when unset), rounded up to the micro-dollar: at 50 % a request that cost one cent at OpenRouter takes 1.5 tokens. Admin settings show and edit it as a percentage. OpenRouter bills each request to the fraction of a cent, so a request can take a tenth of a token. Stabileo keeps no price table
- A request is accepted while the balance is above zero and the account has no other request in flight. The charge is written when the answer ends, and may take the balance below zero by at most one request's cost; an account at or below zero is refused until it has balance again
- A request OpenRouter refuses or fails without reporting a cost costs nothing
- An answer that ends without its cost (the upstream's 15-minute timeout, the caller hanging up, a broken stream, or a request released or closed as stale) is charged from OpenRouter's report of its generation (`GET /generation?id=`, `total_cost` in dollars, with its token counts). The generation id is kept on the request as soon as the stream names it. The request closes with `cost_status` `pending`, and a job (`StabileoAi.Workers.GenerationCost`, queue `ai_costs`) asks for the report with a doubling wait (2, 4, 8 … seconds, fourteen attempts over about four and a half hours), since it takes some seconds to appear. It charges the cost plus the markup once: only a request still `pending` is charged, under the account's lock, and the ledger keeps one `usage` entry per request. Every five minutes another job (`StabileoAi.Workers.StaleRequests`) closes requests a stopped server left started for over 20 minutes and has their cost asked the same way. A request cut before the stream named its generation, or whose report never comes, is closed as `missing`, uncharged and logged, for staff to decide
- A free starting balance (`ai_signup_grant_micros` in `system_settings`, 0 allowed), granted once per account the first time it reads its balance or sends a request, so it shows before the first request and accounts that exist already get it too
- Rate limit per account: 20 requests a minute and 500 a day
- The person sees their balance and their own usage (date, model, tokens, cost), never anyone else's
- Admins see any account's balance and ledger, grant or remove balance with a note (audit-logged), see totals per day and model, and change the flag, the markup on OpenRouter's cost (in percent) and the starting balance in tokens from Settings
- While buying is off, an account without balance asks for trial balance from the Stabileo AI panel. The request is feedback of kind `ai_tokens` (`specs/services/insights.md`); `GET /account` returns the open one as `balance_request` (`{id, status, inserted_at}` or null) so the panel says it is pending, and the admin inbox grants from the request
- Someone given balance by staff is told once on returning to the app: how much, a button to try the assistant and one to send a comment. The app works it out from `GET /usage`: the `admin_grant` entries, corrections taken off, since the last `usage` entry and since the last grant seen on that browser (kept in `localStorage`). The grant is unconditional. The same notice links to the GitHub repository for whoever wants to star it; whether they did is neither asked, checked nor rewarded, since GitHub does not allow stars in exchange for credits
- The admin site's AI page shows the last 30 days (requests, failed ones, what OpenRouter cost, what was charged, the difference), the model the service runs on with a way to change it (audit-logged), the accounts that have a balance (balance, requests, amount charged, amount paid, last use; searchable, sortable, optionally only those who paid) and every payment with its account and status
- No prompt, answer, image or model data is stored or logged: only the request's metadata and token counts. That holds when a request crashes too: every process serving `/api/v1/ai` is flagged, and a log filter (`StabileoAi.ConfidentialLogs`) replaces any crash report it writes, which would name the failed function with its arguments, by the exception's name and where it was raised
- Buying balance, behind its own runtime flag `ai_purchases_enabled` (off by default) and only where the deployment configures a payment source. With it off the service still runs on granted balance
- The person picks one of the amounts offered (5, 10, 20 or 50 dollars). The payment source's own hosted page opens in a new tab, so the model on the canvas is not lost; the person pays there and is sent to a small page on this site (`/ai-payment.html`) that says the tab can be closed. Meanwhile the panel asks the backend about the payment every few seconds, and offers "Check now". Card details never reach Stabileo
- The balance is added by one function that takes a checkout's id, asks the payment source for its state and adds the balance only if it is paid and was not added before. It runs when the payment source notifies the backend, and again when the browser returns from the checkout, so the person sees the balance at once and closing the tab after paying loses nothing. Nothing the browser sends is trusted: the amount and the state come from the payment source. One dollar paid is one hundred tokens; the margin, if any, is taken on usage through the token's value
- A third caller of that same function is a background job (`StabileoAi.Workers.PendingPayments`, on the Oban that `stabileo_marketing` already runs, with its scheduler turned on): every five minutes it takes each payment left `pending` between ten minutes and three days ago and asks the payment source for its state. It covers a notification that never arrived, a webhook that was down or misconfigured, and a person who paid and never came back
- With Stripe: a Checkout Session in `payment` mode on Stripe's hosted page, cards only at first. Events handled: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `refund.created`, `charge.dispute.created`. Any other event is accepted and ignored
- A payment source is a module behind `StabileoAi.Payments.Source` (start a checkout, verify and read a notification). `StabileoAi.Payments.Stripe` is the first; another (Mercado Pago, for one) is added beside it without touching the ledger. `AI_PAYMENT_SOURCE` names the one a deployment uses; unset means no buying
- A refund or a chargeback reported by the payment source removes that balance with a `refund` entry, which may leave the balance below zero; several partial refunds add up to at most what was paid. Refunds are issued by staff in the payment source's own dashboard. A chargeback later decided in Stabileo's favour is not given back automatically: staff add the balance from the admin
- The person sees their payments (date, amount, status); the receipt is the payment source's
- Admins see an account's payments next to its ledger, and totals paid per day
- Connect OpenRouter: one more own-key provider, beside Anthropic and OpenAI. "Connect" opens `https://openrouter.ai/auth?callback_url=…&code_challenge=…&code_challenge_method=S256&state=…` in a popup, as the Google sign-in does, so the open model is not lost. The person signs in and approves there, and may set a spending limit and an expiry on the key. OpenRouter returns to `/openrouter-callback.html` on this site with a one-time `code` (10 minutes) and the `state`; the app takes only the answer carrying its own attempt's `state`, from its own origin, and posts `code`, `code_verifier` and `code_challenge_method` to `https://openrouter.ai/api/v1/auth/keys`, which answers with a `key` on that person's OpenRouter account. The verifier never leaves the page that made it. Usage is billed by OpenRouter to the person
- The OpenRouter key is handled like a pasted key: kept only in this browser's `localStorage`, sent only to `openrouter.ai`, never to Stabileo, never logged; "Disconnect" forgets it, and the panel links to the key's page on OpenRouter, where the person can revoke it. It needs no Stabileo account and none of the backend above. OpenRouter's guide advises keeping the key on a server and out of `localStorage`; the app already keeps pasted keys there, and a key Stabileo's servers never see is the point of this option, so this is a choice made knowingly
- OpenRouter speaks OpenAI's request format and answers browsers directly (`https://openrouter.ai/api/v1/chat/completions`), so it reuses `providers/openai.ts` pointed at OpenRouter, with a choice among three models (`anthropic/claude-opus-5.5`, `openai/gpt-6-astra`, `google/gemini-4-neon`) and without `parallel_tool_calls`, which OpenRouter does not list for them

## Data Model

| Table | Columns that matter | Ownership |
|-------|---------------------|-----------|
| `ai_balances` | `balance_micros` (integer, may be negative), `account_id` (unique) | One row per account, created with the first grant. Written only by `StabileoAi.Ledger`, under a row lock |
| `ai_ledger_entries` | `kind` (enum above), `amount_micros` (signed), `balance_after_micros`, `ai_request_id` (usage), `admin_id` and `note` (admin grant), `source` and `external_id` (purchases, later) | `account_id`. Append-only: never updated or deleted |
| `ai_payments` | `source` (`stripe`), `external_id` (the source's id for the checkout, set once it exists), `external_payment_id` (the source's id for the payment itself, which refunds and chargebacks name), `amount_cents`, `currency` (`usd`), `status` (`pending`, `paid`, `failed`, `expired`, `refunded`, `disputed`), `paid_at`, `refunded_cents` | `account_id`, set from the session when the checkout starts, never from the notification's contents alone |
| `ai_requests` | `provider` (`openrouter`), `model` (OpenRouter's id), `status` (`started`, `completed`, `failed`, `cancelled`), `input_tokens` (uncached), `cached_input_tokens`, `cache_write_tokens`, `output_tokens`, `provider_cost_micros` (what OpenRouter charged), `charged_micros`, `provider_request_id` (OpenRouter's generation id), `cost_status` (`reported` in the answer, `pending` asked of OpenRouter after a cut, `fetched` from it, `missing` never known), `duration_ms`, `finished_at`, `failure` (why OpenRouter did not answer, by category, never in its words) | `account_id`, set from the session, never from input |

## Endpoints

Product: `/api/v1/ai`, behind `StabileoAuth.Plugs.Authenticate` (product tokens).

| Method | Path | Permission | Success | Errors |
|--------|------|------------|---------|--------|
| `GET` | `/account` | owner | `200 {data}`: `balance_micros`, `available` (the OpenRouter key is set), `model`, `max_output_tokens`, `purchases`, `balance_request` | 401, 403 `ai_service_disabled` |
| `GET` | `/usage` | owner | `200 {data, meta}`: the account's ledger, newest first | 401, 403 |
| `POST` | `/chat/completions` | owner | OpenRouter's response, streamed or whole, relayed as is | 401, 402 `insufficient_balance`, 403, 409 `request_in_flight`, 413, 422 `validation_error` with `details` per field (a model not offered, a field not allowed, an output limit over the cap, a tool that is not a function), 429 `rate_limited`, OpenRouter's own status and body when it refuses the request itself (a 400, 404, 413 or 422), 400 `content_refused` (moderation) or `request_refused` (a 403 that names no limit), 502 `provider_error` (it could not be reached), 503 `provider_unavailable` (no key set), 503 `ai_interrupted` (OpenRouter refused Stabileo's key, quota or credit, is limiting requests or is down; `Retry-After` when the request may be sent once more) |
| `DELETE` | `/requests/in-flight` | owner | `{data: {released}}`: the account's requests still marked started are closed as cancelled, so a request cut on its way stops blocking the next one. One still running is stopped first, and keeps blocking until it has; its cost is asked of OpenRouter | 401, 403 |

| `POST` | `/purchases` | owner | `201 {data}`: `checkout_url` to send the browser to; body `amount_cents` | 401, 403 `ai_purchases_disabled`, 422 (amount off the list), 503 `payment_source_unavailable` |
| `POST` | `/purchases/:id/refresh` | owner | `200 {data}`: the payment after asking the payment source for its state; called when the browser returns from the checkout | 401, 403, 404 |
| `GET` | `/purchases` | owner | `200 {data, meta}`: the account's payments, newest first | 401, 403 |

Payment source: `/api/v1/ai/payments`, no session.

| Method | Path | Permission | Success | Errors |
|--------|------|------------|---------|--------|
| `POST` | `/stripe/webhook` | Stripe's signature (`Stripe-Signature`) over the raw body | `200` once the event is applied or was applied before, answered fast: Stripe holds the person on its page for up to 10 seconds waiting for it | 400 on a bad or missing signature; 5xx when it could not be applied, so Stripe sends it again |

Admin: `/api/v1/admin/ai`, behind `StabileoAuth.Plugs.Authenticate, app: "admin"`.

| Method | Path | Permission | Success | Errors |
|--------|------|------------|---------|--------|
| `GET` | `/accounts/:id` | admin | `200 {data}`: balance and ledger | 401, 404 |
| `POST` | `/accounts/:id/grants` | admin | `201 {data}`: the new entry; `amount_micros` (signed, not zero) and `note` | 401, 404, 422 |
| `GET` | `/summary` | admin | `200 {data}`: requests, failed requests, tokens, OpenRouter's cost and charged amount per day and model | 401 |
| `GET` | `/accounts` | admin | `200 {data, meta}`: accounts with a balance, with use and amount paid; `search`, `paid=true`, `sort_by`, `sort_dir`, `limit`, `offset` | 401 |
| `GET` | `/payments` | admin | `200 {data, meta}`: payments with the account's email; `status`, `search`, `sort_by`, `sort_dir`, `limit`, `offset` | 401 |
| `GET` | `/model` | admin | `200 {data}`: `available` (the OpenRouter key is set), `model` in use, `models` listed | 401 |
| `PUT` | `/model` | admin | `200 {data}`: the same after the change; body `model` | 401, 422 |

- Errors from the proxy are in the backend's usual shape, with a status the browser's `kindForStatus` already maps (402 to `billing`, 429 to `rateLimited`); OpenRouter's own error body is relayed only when it is about the request itself. What it says of Stabileo's account, of moderation or of a provider that is down goes out in Stabileo's words: the person would read the first as their own session or balance, and its figures are not theirs to see
- `GET /account` also reports whether buying is available and the amounts offered
- The admin account view includes the account's payments; the summary includes the amount paid
- `PUT /api/v1/admin/settings` gains `ai_purchases_enabled`, `ai_service_enabled`, `ai_markup_percent` (0 to 500) and `ai_signup_grant_micros` (0 or more)

## Permissions

None beyond ownership. Admins act through the admin router.

## Concurrency Invariants and Idempotency

- `ai_balances`: state on one row. Every grant and charge runs in a transaction that locks the row `FOR UPDATE`, writes the ledger entry and updates the balance together. Test: concurrent charges and grants on real connections end at the exact sum
- One request in flight per account: starting a request locks the balance row, refuses if a `started` request younger than the request timeout exists, then inserts the `ai_requests` row. Test: several starts at once, exactly one accepted
- `ai_ledger_entries`: one `signup_grant` per account (partial unique index on `account_id` where `kind = 'signup_grant'`), one `usage` per request (unique on `ai_request_id`), and one entry per payment (unique on `source`, `external_id`), each with a duplicate-insert test
- `ai_requests`: a `started` row whose process died stops counting as in flight after 20 minutes, and is closed as `failed`, uncharged, when the account next starts a request. A live request always ends before that: the upstream is cut at 15 minutes even while it keeps sending, and the server repeats a request only when the refusal took a minute or less

- `ai_payments`: one row per checkout (unique on `source`, `external_id`). Applying a notification locks the payment row, moves its status and writes the ledger entry in one transaction, so the same notification delivered twice, or two at once, adds the balance once. Test: the paid notification applied concurrently and repeatedly yields one `purchase` entry
- Notifications can arrive out of order (a refund before the paid event): each is applied against the payment's current status, and one that cannot apply yet is answered 5xx so it is sent again

No idempotency keys: a retried request is a new request to OpenRouter and is charged as one. The service repeats a request by itself at most once, and only when OpenRouter refused it before generating (`StabileoAi.ProviderFailure`): never after content, a cut, a timeout or a 5xx other than a 503, whose cost is uncertain. Each request to OpenRouter goes on a connection of its own and is sent once (`StabileoAi.HttpOnce`): Erlang's `:httpc` sends it again by itself when a connection it reuses drops, even with half the answer delivered, and when a 503 carries `Retry-After`, which it offers no way to turn off in OTP 27.

## Non-functional Requirements

- Stabileo's OpenRouter key is read only in `config/runtime.exs` (`OPENROUTER_API_KEY`), never sent to the browser, never logged
- Answers are streamed through as they arrive; the backend holds only the usage fields. A request may last several minutes, so the endpoint and the proxy in front of it must not cut an active stream, and the browser streams when it talks to the backend
- A cap on the request body, 40 MB under `/api/v1/ai` (images included; the rest of the API keeps 8 MB), and on output tokens, 64,000; both above what the app sends today (32,000 output tokens)
- The loss an account can cause is bounded by one request's cost; the starting balance times the accounts someone is willing to create is the service's abuse surface, which is why it is a setting that can be zero
- Usage accounting must hold if the person closes the tab mid-answer: the charge is written by the backend when the upstream ends, not when the browser confirms
- The payment source is named by `AI_PAYMENT_SOURCE` and Stripe's keys (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`) are read only in `config/runtime.exs`. The webhook is the one route that trusts no session: it verifies the signature over the raw body, which the endpoint keeps for `/api/v1/ai/payments`, and rejects timestamps more than five minutes off
- The amount added comes from the payment row written when the checkout started and from the amount the source says was paid, which must agree; never from anything the browser sends on return
- Taxes, invoices and the terms of sale (refund policy, whether balance expires) are decided before `ai_purchases_enabled` is turned on in production
- The privacy policy and the terms must say that, with Stabileo AI, the conversation and the model on the canvas pass through Stabileo's servers on their way to OpenRouter and the model's provider, and are not stored by Stabileo

## Dependencies

| Dependency | Purpose |
|------------|---------|
| `stabileo_auth` | Authentication plugs, admin audit log |
| `StabileoRepo.Features` | `ai_service_enabled`, the token's value at OpenRouter and starting balance |
| Mint | The HTTP client that forwards to OpenRouter: streams, and never repeats a request |
| OpenRouter (chat completions) | The models of the paid service, and the cost of each request |
| Stripe (Checkout and webhooks) | The first payment source |
| Oban | The payment check; persisted in Postgres, so it survives a restart or a deploy |
| OpenRouter (OAuth PKCE, chat completions) | The connect option, from the browser only |

## Demo Data

The seeds give each demo account a balance of 5 dollars. In development the backend reads `OPENROUTER_API_KEY` from the environment of `make backend.run`; without it the service is not offered. Tests swap the call to OpenRouter for a stub (`StabileoAi.UpstreamStub`).

## Test Scenarios

| Scenario | Expected Result |
|----------|-----------------|
| Request with balance, OpenRouter answers | Answer relayed unchanged; request `completed`; one `usage` entry for 1.5 times the cost reported; balance lowered by it |
| Streamed answer | Chunks relayed in order, comment lines included; cost read from the last chunk; charged once |
| Cost | OpenRouter's `usage.cost` in micro-dollars times 10,000 over the token's value, rounded up; the value staff set is the one applied |
| Balance at zero or below | 402 `insufficient_balance`; OpenRouter never called |
| First use by an account | `signup_grant` written once, on reading the balance or on a request; a second concurrent first use does not grant twice |
| Second request while one is in flight | 409 `request_in_flight` |
| The caller hangs up mid-stream | OpenRouter is no longer read: the request closes as `cancelled` at once and the account can ask again |
| Model off the list, field off the allowlist, output limit over the cap, body too large | 422 or 413; OpenRouter never called; nothing charged |
| OpenRouter refuses the request itself (too long, a wrong field) | Error relayed with its status; request `failed`, `failure` `invalid_request`; nothing charged |
| Error inside a 200 answer, streamed or whole | Relayed; request `failed` |
| OpenRouter refuses for Stabileo's own account: the key's limit, the organization's budget, the account's credit, the in-flight budget, the key itself | 503 `ai_interrupted` without OpenRouter's body; the category on the request and in the log; nothing charged, also after the costs of cut requests are asked; the account free to ask again |
| The quota has room by the time it is read again, because it renewed, was raised, or an authorised raise just made it (`ai-provider.md`) | The same request goes to OpenRouter once more: one answer, one charge |
| The account cancels before the request is sent, or while the quota is read again | Nothing is sent, or nothing more; request `cancelled`, nothing charged; 503 `ai_interrupted` without `Retry-After` |
| OpenRouter's refusal is longer than 256 kB | It is not read further; its status alone says what it was |
| OpenRouter's certificate is for another host, or signed by nobody the server trusts | Nothing is sent, the key included |
| A limit that passes, with `Retry-After` of 30 s or less | 503 with `Retry-After`; the browser waits and sends the same request once more with `X-Stabileo-AI-Resend`; refused again, the answer carries no `Retry-After` |
| Cancelled, or another account signed in, while the browser waits or renews the session | Nothing more is sent |
| The connection to OpenRouter drops, before the answer or halfway through it | OpenRouter receives one request; what had arrived is kept and nothing is repeated |
| The service stays interrupted | The person reads that the interruption is Stabileo's and nothing was taken from the balance; the request stays in the conversation with its button to send it again; drawings to be read stay attached, also when the answer was cut after it had started |
| Moderation, or a 403 that names no limit | 400 without OpenRouter's body; not counted as want of funds |
| Person cancels mid-answer, or the tab closes | OpenRouter no longer read; request `cancelled`, `cost_status` `pending`; charged once OpenRouter reports the generation's cost |
| The upstream's timeout cuts an answer whose stream named its generation | Request `failed`, `pending`; the cost OpenRouter reports, plus the markup, charged once |
| OpenRouter's report is not there yet | Asked again with a doubling wait; charged when it comes |
| The report never comes, or the stream was cut before naming its generation | Request uncharged, `cost_status` `missing`, logged |
| The cost job runs twice | One `usage` entry; the second run finds nothing pending |
| Flag off, or OpenRouter key unset | 403 `ai_service_disabled` or 503 `provider_unavailable`; `/config` says so |
| Signed out, or an admin token | 401 |
| Another account's usage | Never returned |
| Rate limit passed | 429 `rate_limited` |
| Admin grant, positive and negative | Entry with admin and note; balance changed; audit log entry |
| Concurrent charges and grants | Balance equals the sum of the ledger |
| Stabileo's key | In no response, error or log line |
| A request that crashes while being served | The log names the exception and where it was raised, with none of the request's contents; a crash elsewhere in the backend is logged in full |
| Start a purchase | `pending` payment for the account; `checkout_url` returned; balance unchanged |
| Paid notification | Payment `paid`; one `purchase` entry for the amount; balance raised |
| Same notification again, or twice at once | 200; still one entry |
| Notification with a bad signature, or an old timestamp | 400; nothing written |
| Paid amount differs from the payment row | Not applied; logged for staff |
| Browser returns from the checkout before the notification | The refresh asks the payment source, adds the balance if paid; the notification arriving later adds nothing more |
| Refresh of an unpaid, or another account's, checkout | Nothing added; 404 for another account's |
| Paid, but no notification arrives and the browser never returns | The background check finds it paid and adds the balance once |
| Background check while the notification is being applied | One `purchase` entry |
| Checkout abandoned | Payment `expired`; nothing added |
| Refund, full and partial | `refund` entry for that amount; balance lowered, below zero if already spent |
| Chargeback | Payment `disputed`; balance removed as a refund |
| Amount off the list, purchases flag off, no payment source configured | 422, 403 `ai_purchases_disabled`, 503; no checkout started |
| Another account's payments | Never returned |
| Browser: Stabileo AI chosen | Requests go to the backend with the access token; no key is read from `localStorage`; the balance shows and updates after an answer |
| Browser: connect OpenRouter | Returns with a code; the key is stored in this browser only; requests go to `openrouter.ai` and to no Stabileo endpoint |
| Browser: OpenRouter code from another attempt, or the person cancels there | No key stored; the panel says the connection failed |
| Browser: disconnect OpenRouter | Key removed from `localStorage`; the panel offers Connect again |
| Browser: own key chosen | No request reaches a Stabileo endpoint, as today |

## Phases

1. Proxy, ledger, balance, starting balance, admin grants, flags. Built
2. Buying balance: the payment-source interface, Stripe, the purchase screens, refunds. Built; run against Stripe's sandbox only
3. One upstream: every request goes to OpenRouter and is charged from the cost it reports. Built; never run against OpenRouter with a real key
4. Connecting an OpenRouter account in place of pasting a key (browser only). Built; never run against OpenRouter with a real account
5. Delete `ai-backend/`

## Open Questions

- Whether to apply to OpenAI's "Sign in with ChatGPT" partner programme, which would let a person spend their ChatGPT plan in Stabileo
- Whether the person chooses the model. Today staff choose one for everyone
- The build prompts were written against Claude Opus 5.5 through Anthropic's own request format; how well each listed model builds structures through OpenRouter's has not been measured
- How long `ai_requests` rows are kept
- The amounts offered (5, 10, 20 and 50 dollars for now)
- An answer whose usage carries no `cost` is closed with a cost of zero and a warning in the log. OpenRouter documents the cost as always present; if that ever fails, `GET /api/v1/generation` by the generation id would recover it
- Taxes and invoices: who must be charged tax, and whether Stripe's tax product handles it
- Refund policy, and whether unused balance expires

## External Facts

Checked on 2026-12-02 against the sources named. Each is something this design depends on and does not control.

| Fact | Source |
|------|--------|
| Anthropic "does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users"; developers use API keys | `code.claude.com/docs/en/legal-and-compliance` |
| OpenAI's "Sign in with ChatGPT" lets a person use their Go, Plus, Pro or Business plan in a third-party app. It "launched with a limited set of partners"; other commercial developers file an interest form | `help.openai.com/en/articles/20001542` |
| OpenRouter returns usage with every response, with no parameter to ask for it: `usage.cost` is "the total amount charged to your account", beside `prompt_tokens`, `completion_tokens`, `prompt_tokens_details.cached_tokens` and `cache_write_tokens`. When streamed it is in an extra chunk "sent just before the `[DONE]` message", whose one choice repeats the `finish_reason` | `openrouter.ai/docs`, usage accounting and streaming |
| OpenRouter sends comment lines (`: OPENROUTER PROCESSING`) in a stream, and can answer 200 with an `error` object, streamed ("a chunk that carries a top-level `error`") or whole | `openrouter.ai/docs`, streaming and errors |
| OpenRouter's statuses: 401 invalid credentials, 402 "insufficient credits", 403 moderation or permissions, 429 rate limited, 502 model down, 503 no provider available | `openrouter.ai/docs`, errors |
| A limit names itself in `error.metadata.limit_source`: `openrouter_key_limit`, `openrouter_guardrail_budget` and `openrouter_workspace_budget` with a 403, `openrouter_credits` and `openrouter_in_flight_budget` with a 402. Budgets are refused "before it reaches a provider". The in-flight one is transient and comes with `Retry-After`; the others do not (read 2026-12-30) | `openrouter.ai/docs`, limits and errors |
| OpenRouter passes the providers' prices through "without any markup" and charges 5.5% (0.80 dollars minimum) when credits are bought by card | `openrouter.ai/docs/faq` |
| OpenRouter's ids for the listed models, and that it lists `max_completion_tokens`, `reasoning_effort`, `tools`, `tool_choice` and `response_format` for the four of the paid service but not `parallel_tool_calls`. For `google/gemini-4-neon` it does not list `max_completion_tokens`, so the paid service, which relies on that cap, does not offer it | `openrouter.ai/api/v1/models` |
| The installed `openai` SDK (7.47.0) takes `baseURL` and sends its `apiKey` as `Authorization: Bearer` | `web/node_modules` |
| Stripe Checkout: webhooks are required to add what was paid for, the return page alone is not enough; the function that does it "might be called multiple times, possibly concurrently" for one session and must check `payment_status`; Stripe also recommends running it on the return page | `docs.stripe.com/checkout/fulfillment` |
| Stripe refunds may be partial and are reported by `refund.created` (and `charge.refunded`) | `docs.stripe.com/refunds` |
| The Stripe event names in Features exist as written | `docs.stripe.com/api/events/types` |
| OpenRouter's PKCE flow, parameters, 10-minute code, exchange endpoint and `key` answer are as written in Features; its guide advises server-side storage of the key | `openrouter.ai/docs/guides/overview/auth/oauth` |
| OpenRouter's exchange and chat endpoints accept requests from any browser origin, with the headers the OpenAI SDK adds | Preflight requests sent to both endpoints |
