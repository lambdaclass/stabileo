# AI

## Description

Stabileo AI as a service: a signed-in person uses the assistant without an API key of their own, and pays for what they use from a prepaid balance. The backend is a metered proxy. The browser sends the provider's own request to the backend, the backend adds Stabileo's key, forwards it, relays the answer and charges the account for the tokens the provider reports. Lives in a new app, `stabileo_ai`; schemas in `stabileo_repo`.

The backend never reads a model's structure. Prompts, tools and the validation of what the assistant proposes stay in the browser (`web/src/lib/ai`), as they are today. Running the assistant on one's own key stays, free, and never touches the backend.

The person buys balance by card. Stripe is the first payment source, behind an interface, and a deployment selects its source by configuration. 
A person who would rather pay a provider directly can also connect an OpenRouter account with a login, in place of pasting a key. That part is browser only. Logging in with a Claude or ChatGPT account is not part of this: Anthropic does not allow it in third-party apps, and OpenAI offers it to approved partners only (see External Facts).

This spec covers the whole feature: the proxy, the ledger and the balance, buying balance, and connecting OpenRouter.

## Features

- Built wherever accounts are built (`accounts` in `web/config/features.json`), and switched on per deployment by the runtime flag `ai_service_enabled` (`system_settings`, toggled from the admin site, off by default). A provider whose key the deployment does not set is not offered. `/config` reports `ai_service_enabled`, `GET /account` the providers available, and the browser offers Stabileo AI only when the account flags (`user_login_enabled`, `google_login`) allow signing in. A second build flag was left out: the service cannot exist without accounts, and the per-deployment switch is the runtime one
- Three providers, Anthropic, OpenAI and Google (Gemini), each with a fixed list of allowed models (`StabileoAi.Models`: Claude Opus 5.5 and Claude Sonnet 5.5, GPT-6 Astra, Gemini 4 Neon). Each provider runs on one of its models at a time: the one staff chose from the admin site (`ai_model_<provider>` in `system_settings`), else the first listed. A request may name any listed model and is sent on the chosen one, so the person never picks it and a change takes effect on the next request. The browser's provider choice gains an entry, `stabileo`, beside the own-key ones; inside it the person picks among the providers the deployment has a key for. Gemini is reached through its OpenAI-compatible address, so it shares OpenAI's request and response shape; Google's address refuses requests made from a browser, so Gemini is offered through Stabileo AI and through OpenRouter, never with a pasted key
- Pass-through: the browser's existing adapters (`providers/anthropic.ts`, `providers/openai.ts`) point their SDK at the backend (`baseURL`) and send the account's access token as the bearer token (`authToken` in the Anthropic SDK, `apiKey` in the OpenAI one). The request and response bodies are the provider's own, so images and tools need nothing new on the backend
- Usage is read from the provider's answer. Anthropic: `usage` in the body, or when streamed `message_start` (input and cache tokens) and the cumulative `usage` of `message_delta`. OpenAI: `usage` in the body, or when streamed the last chunk, which the backend asks for by setting `stream_options.include_usage` itself. Reasoning tokens are counted as output, as the providers bill them
- The backend checks each request before forwarding it: a model on the list, an output-token limit at or under the cap, a body at or under the size cap, and no field outside an allowlist (so no provider-side tools, batches or other features priced differently)
- Balance in micro-dollars (integer, 1 USD = 1,000,000), shown to the person in dollars. Every change is one row in an append-only ledger with a kind: `signup_grant`, `admin_grant`, `usage`, `refund`, and later `purchase` and `subscription_grant`. A subscription is one more source of grants, so it needs no new model
- A request costs the provider's price for its tokens (input, output, cached input, each per model, in `StabileoAi.Pricing`) plus a margin (`ai_margin_percent` in `system_settings`), rounded up to the micro-dollar
- A request is accepted while the balance is above zero and the account has no other request in flight. The charge is written when the answer ends, and may take the balance below zero by at most one request's cost; an account at or below zero is refused until it has balance again
- A request the provider refuses or fails without reporting usage costs nothing
- When the person cancels or the tab closes mid-answer, the backend does not cut the upstream: it reads the answer to its end and charges the usage reported, the same as a finished one. A stream cut short carries no final usage (OpenAI says so for its last chunk; Anthropic's output count arrives at the end), so cutting it would mean charging a guess
- A free starting balance (`ai_signup_grant_micros` in `system_settings`, 0 allowed), granted once per account the first time it reads its balance or sends a request, so it shows before the first request and accounts that exist already get it too
- Rate limit per account: 20 requests a minute and 500 a day
- The person sees their balance and their own usage (date, model, tokens, cost), never anyone else's
- Admins see any account's balance and ledger, grant or remove balance with a note (audit-logged), see totals per day, provider and model, and change the flag, the margin and the starting balance from Settings
- The admin site's AI page shows the last 30 days (requests, failed ones, what the providers cost, what was charged, the difference), the model each provider runs on with its prices and a way to change it (audit-logged), the accounts that have a balance (balance, requests, amount charged, amount paid, last use; searchable, sortable, optionally only those who paid) and every payment with its account and status
- No prompt, answer, image or model data is stored or logged: only the request's metadata and token counts. That holds when a request crashes too: every process serving `/api/v1/ai` is flagged, and a log filter (`StabileoAi.ConfidentialLogs`) replaces any crash report it writes, which would name the failed function with its arguments, by the exception's name and where it was raised
- Buying balance, behind its own runtime flag `ai_purchases_enabled` (off by default) and only where the deployment configures a payment source. With it off the service still runs on granted balance
- The person picks one of the amounts offered (5, 10, 20 or 50 dollars). The payment source's own hosted page opens in a new tab, so the model on the canvas is not lost; the person pays there and is sent to a small page on this site (`/ai-payment.html`) that says the tab can be closed. Meanwhile the panel asks the backend about the payment every few seconds, and offers "Check now". Card details never reach Stabileo
- The balance is added by one function that takes a checkout's id, asks the payment source for its state and adds the balance only if it is paid and was not added before. It runs when the payment source notifies the backend, and again when the browser returns from the checkout, so the person sees the balance at once and closing the tab after paying loses nothing. Nothing the browser sends is trusted: the amount and the state come from the payment source. One dollar paid is one dollar of balance; the margin is taken on usage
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
| `ai_requests` | `provider`, `model`, `status` (`started`, `completed`, `failed`, `cancelled`), `input_tokens` (uncached), `cached_input_tokens`, `cache_write_tokens`, `output_tokens`, `provider_cost_micros`, `charged_micros`, `provider_request_id`, `duration_ms`, `finished_at` | `account_id`, set from the session, never from input |

## Endpoints

Product: `/api/v1/ai`, behind `StabileoAuth.Plugs.Authenticate` (product tokens).

| Method | Path | Permission | Success | Errors |
|--------|------|------------|---------|--------|
| `GET` | `/account` | owner | `200 {data}`: `balance_micros`, `providers` with their models, `max_output_tokens` | 401, 403 `ai_service_disabled` |
| `GET` | `/usage` | owner | `200 {data, meta}`: the account's ledger, newest first | 401, 403 |
| `POST` | `/anthropic/v1/messages` | owner | The provider's response, streamed or whole, relayed as is | 401, 402 `insufficient_balance`, 403, 409 `request_in_flight`, 413, 422 `validation_error` with `details` per field (a model not offered, a field not allowed, an output limit over the cap, a provider-side tool), 429 `rate_limited`, the provider's own status and body when it answers with an error, 502 `provider_error` (it could not be reached), 503 `provider_unavailable` (no key set) |
| `POST` | `/openai/v1/chat/completions` | owner | Same | Same |
| `POST` | `/gemini/v1/chat/completions` | owner | Same | Same |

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
| `GET` | `/summary` | admin | `200 {data}`: requests, failed requests, tokens, provider cost and charged amount per day, provider and model | 401 |
| `GET` | `/accounts` | admin | `200 {data, meta}`: accounts with a balance, with use and amount paid; `search`, `paid=true`, `sort_by`, `sort_dir`, `limit`, `offset` | 401 |
| `GET` | `/payments` | admin | `200 {data, meta}`: payments with the account's email; `status`, `search`, `sort_by`, `sort_dir`, `limit`, `offset` | 401 |
| `GET` | `/models` | admin | `200 {data}`: per provider whether its key is set, the model in use, and each listed model with its prices | 401 |
| `PUT` | `/models/:provider` | admin | `200 {data}`: the same list after the change; `model` | 401, 404, 422 |

- Errors from the proxy are in the backend's usual shape, with a status the browser's `kindForStatus` already maps (402 to `billing`, 429 to `rateLimited`); a provider's own error body is relayed with its status, without Stabileo's key or account details
- `GET /account` also reports whether buying is available and the amounts offered
- The admin account view includes the account's payments; the summary includes the amount paid
- `PUT /api/v1/admin/settings` gains `ai_purchases_enabled`, `ai_service_enabled`, `ai_margin_percent` (0 to 500) and `ai_signup_grant_micros` (0 or more)

## Permissions

None beyond ownership. Admins act through the admin router.

## Concurrency Invariants and Idempotency

- `ai_balances`: state on one row. Every grant and charge runs in a transaction that locks the row `FOR UPDATE`, writes the ledger entry and updates the balance together. Test: concurrent charges and grants on real connections end at the exact sum
- One request in flight per account: starting a request locks the balance row, refuses if a `started` request younger than the request timeout exists, then inserts the `ai_requests` row. Test: several starts at once, exactly one accepted
- `ai_ledger_entries`: one `signup_grant` per account (partial unique index on `account_id` where `kind = 'signup_grant'`), one `usage` per request (unique on `ai_request_id`), and one entry per payment (unique on `source`, `external_id`), each with a duplicate-insert test
- `ai_requests`: a `started` row whose process died stops counting as in flight after 15 minutes, and is closed as `failed`, uncharged, when the account next starts a request

- `ai_payments`: one row per checkout (unique on `source`, `external_id`). Applying a notification locks the payment row, moves its status and writes the ledger entry in one transaction, so the same notification delivered twice, or two at once, adds the balance once. Test: the paid notification applied concurrently and repeatedly yields one `purchase` entry
- Notifications can arrive out of order (a refund before the paid event): each is applied against the payment's current status, and one that cannot apply yet is answered 5xx so it is sent again

No idempotency keys: a retried request is a new request to the provider and is charged as one.

## Non-functional Requirements

- Stabileo's provider keys are read only in `config/runtime.exs` (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`), never sent to the browser, never logged
- Answers are streamed through as they arrive; the backend holds only the usage fields. A request may last several minutes, so the endpoint and the proxy in front of it must not cut an active stream, and the browser's OpenAI adapter streams when it talks to the backend
- A cap on the request body, 40 MB under `/api/v1/ai` (images included; the rest of the API keeps 8 MB), and on output tokens, 64,000; both above what the app sends today (32,000 output tokens)
- The loss an account can cause is bounded by one request's cost; the starting balance times the accounts someone is willing to create is the service's abuse surface, which is why it is a setting that can be zero
- Usage accounting must hold if the person closes the tab mid-answer: the charge is written by the backend when the upstream ends, not when the browser confirms
- The payment source is named by `AI_PAYMENT_SOURCE` and Stripe's keys (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`) are read only in `config/runtime.exs`. The webhook is the one route that trusts no session: it verifies the signature over the raw body, which the endpoint keeps for `/api/v1/ai/payments`, and rejects timestamps more than five minutes off
- The amount added comes from the payment row written when the checkout started and from the amount the source says was paid, which must agree; never from anything the browser sends on return
- Taxes, invoices and the terms of sale (refund policy, whether balance expires) are decided before `ai_purchases_enabled` is turned on in production
- The privacy policy and the terms must say that, with Stabileo AI, the conversation and the model on the canvas pass through Stabileo's servers on their way to the provider, and are not stored

## Dependencies

| Dependency | Purpose |
|------------|---------|
| `stabileo_auth` | Authentication plugs, admin audit log |
| `StabileoRepo.Features` | `ai_service_enabled`, margin and starting balance |
| An HTTP client that streams responses | Forwarding to the providers |
| Anthropic, OpenAI and Gemini APIs | The models |
| Stripe (Checkout and webhooks) | The first payment source |
| Oban | The payment check; persisted in Postgres, so it survives a restart or a deploy |
| OpenRouter (OAuth PKCE, chat completions) | The connect option, from the browser only |

## Demo Data

The seeds give each demo account a balance of 5 dollars. In development the backend reads `ANTHROPIC_API_KEY` and `OPENAI_API_KEY` from the environment of `make backend.run`; without one the service offers no provider. Tests swap the call to the provider for a stub (`StabileoAi.UpstreamStub`).

## Test Scenarios

| Scenario | Expected Result |
|----------|-----------------|
| Request with balance, provider answers | Answer relayed unchanged; request `completed`; one `usage` entry for the exact cost; balance lowered by it |
| Streamed answer | Chunks relayed in order; usage read from the stream; charged once |
| Cost | Tokens times the model's prices plus the margin, rounded up; pinned per model with fixed numbers |
| Balance at zero or below | 402 `insufficient_balance`; provider never called |
| First use by an account | `signup_grant` written once, on reading the balance or on a request; a second concurrent first use does not grant twice |
| Second request while one is in flight | 409 `request_in_flight` |
| Model off the list, field off the allowlist, output limit over the cap, body too large | 422 or 413; provider never called; nothing charged |
| Provider error without usage | Error relayed with its status; request `failed`; nothing charged |
| Person cancels mid-answer, or the tab closes | Upstream read to its end; request `cancelled`; charged for the usage reported |
| Flag off, or provider key unset | 403 `ai_service_disabled` or 503 `provider_unavailable`; `/config` says so |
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
| Gemini answer | Relayed in OpenAI's shape; thinking tokens counted as output whether inside `completion_tokens` or only in `total_tokens` |
| Amount off the list, purchases flag off, no payment source configured | 422, 403 `ai_purchases_disabled`, 503; no checkout started |
| Another account's payments | Never returned |
| Browser: Stabileo AI chosen | Requests go to the backend with the access token; no key is read from `localStorage`; the balance shows and updates after an answer |
| Browser: connect OpenRouter | Returns with a code; the key is stored in this browser only; requests go to `openrouter.ai` and to no Stabileo endpoint |
| Browser: OpenRouter code from another attempt, or the person cancels there | No key stored; the panel says the connection failed |
| Browser: disconnect OpenRouter | Key removed from `localStorage`; the panel offers Connect again |
| Browser: own key chosen | No request reaches a Stabileo endpoint, as today |

## Phases

1. Proxy, ledger, balance, starting balance, admin grants, flags. Claude and OpenAI. Staff use it on granted balance. Built
2. Buying balance: the payment-source interface, Stripe, the purchase screens, refunds. Built; run against Stripe's sandbox only
3. Gemini: a backend route and a browser adapter. Built; never run against Google itself
4. Connecting an OpenRouter account in place of pasting a key (browser only). Built; never run against OpenRouter with a real account
5. Delete `ai-backend/`

## Open Questions

- Whether to apply to OpenAI's "Sign in with ChatGPT" partner programme, which would let a person spend their ChatGPT plan in Stabileo
- Whether the person chooses the model. Today staff choose one per provider
- Claude Haiku 5.5 is not listed: Anthropic prices it five times higher for prompts over 100,000 tokens, and `StabileoAi.Models` has one price per model
- The build prompts were written against Claude Opus 5.5; how well Claude Sonnet 5.5 builds structures has not been measured
- How long `ai_requests` rows are kept
- Whether GPT-6 Astra charges more for very long prompts (one unofficial source says double above about 272,000 input tokens). The app's prompts are far below that, but `StabileoAi.Models` has one price per model and would under-charge such a request
- The amounts offered (5, 10, 20 and 50 dollars for now)
- Whether Gemini's OpenAI-compatible address accepts every field the app sends (`max_completion_tokens`, `reasoning_effort`, a strict JSON schema, `stream_options`) and how it reports thinking tokens. It could not be tried without a Google key; the first real request will tell
- Taxes and invoices: who must be charged tax, and whether Stripe's tax product handles it
- Refund policy, and whether unused balance expires

## External Facts

Checked on 2026-12-02 against the sources named. Each is something this design depends on and does not control.

| Fact | Source |
|------|--------|
| Anthropic "does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users"; developers use API keys | `code.claude.com/docs/en/legal-and-compliance` |
| OpenAI's "Sign in with ChatGPT" lets a person use their Go, Plus, Pro or Business plan in a third-party app. It "launched with a limited set of partners"; other commercial developers file an interest form | `help.openai.com/en/articles/20001542` |
| Prices in `StabileoAi.Models`, per million tokens: Claude Opus 5.5 at 4 dollars in, 20 out, 0.20 cached, 5 cache write; Claude Sonnet 5.5 at 2 in, 10 out, 0.10 cached, 2.50 cache write (Anthropic's pricing page); GPT-6 Astra at 10 in, 50 out, 1 cached; Gemini 4 Neon at 3 in, 15 out, 0.15 cached | Anthropic's model table; OpenRouter's model list (`openrouter.ai/api/v1/models`), which carries each provider's price and agrees on all three; Google's own price page was not read |
| OpenRouter's ids for the three models, and that it lists `max_completion_tokens`, `reasoning_effort`, `tools`, `tool_choice` and `response_format` for them but not `parallel_tool_calls` | `openrouter.ai/api/v1/models` |
| Gemini's OpenAI-compatible address (`generativelanguage.googleapis.com/v1beta/openai/chat/completions`) exists and refuses a browser's preflight request | A request and a preflight sent to it without a key |
| Anthropic streaming: `message_start` carries `input_tokens`, `cache_creation_input_tokens` and `cache_read_input_tokens`; the `usage` of `message_delta` is cumulative | `platform.claude.com/docs/en/build-with-claude/streaming` |
| OpenAI streaming: with `stream_options.include_usage` one extra chunk before `[DONE]` carries the request's usage; "if the stream is interrupted, you may not receive the final usage chunk" | OpenAI API reference, chat completions |
| The installed SDKs (`@anthropic-ai/sdk` 1.3.0, `openai` 7.47.0) take `baseURL`; the Anthropic one sends `authToken` as `Authorization: Bearer` | `web/node_modules` |
| Stripe Checkout: webhooks are required to add what was paid for, the return page alone is not enough; the function that does it "might be called multiple times, possibly concurrently" for one session and must check `payment_status`; Stripe also recommends running it on the return page | `docs.stripe.com/checkout/fulfillment` |
| Stripe refunds may be partial and are reported by `refund.created` (and `charge.refunded`) | `docs.stripe.com/refunds` |
| The Stripe event names in Features exist as written | `docs.stripe.com/api/events/types` |
| OpenRouter's PKCE flow, parameters, 10-minute code, exchange endpoint and `key` answer are as written in Features; its guide advises server-side storage of the key | `openrouter.ai/docs/guides/overview/auth/oauth` |
| OpenRouter's exchange and chat endpoints accept requests from any browser origin, with the headers the OpenAI SDK adds | Preflight requests sent to both endpoints |
