# Spending control

The economics simulation (`_docs/21/02`) found that, with a frontier model, reading a large set of drawings can cost more than a whole month of Stabileo+ credits. Spending control lets the person see that before it happens, choose a cheaper way, confirm what they accept, and never be charged twice for one click; and it makes the server, not the browser, decide what is set aside and what is charged.

Everything below runs in the sandbox (`test` mode), behind the build-time `billing` switch and the runtime `billing_enabled`. The real AI proxy (`/api/v1/ai/chat/completions`) has no quotes or holds: it reads `live` balances only and has its own bound per request (last section). The AI panel spends through the sandbox's own AI route (below), which answers with a simulated provider and never calls a real one.

## What the person sees

**The Consumo tab** (billing dialog):

| Part | What it does |
|---|---|
| Figures | Available (balance less what is set aside, never below zero), set aside, and spent this month against the monthly cap |
| Warnings | Before running short: common operations whose price no longer fits, monthly cap near (80 %) or reached, credits expiring within 7 days |
| What it costs | For an operation, a model and a number of sheets: the typical and the expensive case in credits (p50–p95, rounded up), labeled "medido" or "estimado" |
| When it does not fit | Why (per-operation cap, monthly cap, not enough available) and cheaper ways: another model, one sheet at a time, one element instead of a whole review, one question instead of a conversation |
| Confirmation | Above a threshold (100 credits by default) it asks first, with the quote's price |
| Try it | Reserves the quote and runs the operation on the server's simulated AI, step by step; shows what it used and what was released |
| Limits | Confirmation threshold, most per operation, most per month: the policy's defaults, or the person's own |
| History | Added, set aside, used, released (with how the operation ended: finished, failed, cancelled, ran out), expired, taken back, restored |

**The AI panel**, in the sandbox, with the Stabileo service as its source: before building it prices the request, asks in the panel when the price is above the threshold, reserves, runs every call of the operation against the hold, and closes it. When nothing runs it says why: over a limit or not enough credits, declined, the control not answering, or a reservation whose result is unknown.

## How it works

**Quotes** (`ai_spend_quotes`). An estimate is stored as a quote: account, mode, operation, tier, model, sheets, the price in whole credits rounded up from the expensive case, whether it needs confirmation, and 15 minutes to use it. A reservation names a quote, never an amount; an amount sent by the browser is ignored. The confirmation names the quote too (`confirm: <quote_id>`), so a confirmation given for a cheap operation never covers a dearer one. A quote is used once; another account's quote is not found; an expired one is refused; one whose price changed by the time it is reserved is refused as `quote_stale` and must be asked again.

**One judgement.** Estimates and reservations judge an amount the same way (`Spend.assess/2`), under the account's lock, after applying expiries and starting waiting grants: the per-operation cap, then the month (spent this calendar month plus what open holds keep aside) against the monthly cap, then what is available. An amount exactly at a cap fits. Concurrent reservations are serialized on the balance row: twelve at once against credits for ten give ten holds.

**Holds** (`StabileoAi.Holds`, `ai_credit_holds`). A hold sets credits aside for one operation without taking them from the balance; it only lowers what is available. Every transition is an event (`ai_credit_hold_events`): reserved, executing, consumed, step_failed, finalized, failed, cancelled, released, expired.

**Idempotency.** One hold per account, mode and key (unique index). The same key with the same quote answers that hold whatever became of it, so a double click or a retry after a lost answer never reserves twice; the same key with another quote is refused as `idempotency_key_reused`, naming the hold it already has. Each step key is charged once (partial unique index on consumed events): the same step with the same request answers the first charge; the same step key with another request is `step_key_reused`.

**The sandbox AI route** (`POST /api/v1/billing/sandbox/ai/chat/completions`, `StabileoBilling.SandboxAi`). Shaped like the AI service so the app's client reaches it unchanged. A step names its hold (`X-Stabileo-AI-Reservation`), a step key (`X-Stabileo-AI-Step`) and its operation (`X-Stabileo-AI-Operation`). It runs only when:

- the hold is the signed-in account's own, in `test` mode, open and in time;
- the operation is one the hold covers, the model is the hold's model, and no request carries more sheets than the hold was priced for;
- its worst case fits both what the hold has left and what the account still has after its other holds: the answer's length is cut to fit, and a step whose shortest answer does not fit is refused before it runs.

What the step costs is measured on the server from the simulated usage, with the service's markup, and charged to the hold. The provider is `StabileoBilling.SandboxAi.Provider`: no network, no key, the same answer and the same token counts for the same request, so a replayed step reads exactly what was charged. Test credits therefore pay for simulated answers and nothing else.

**What a quote covers** (`Estimates.requests/1`, sent as `covers` with every quote and hold). A request keeps the operation the AI service names it by; the quote lists every call the panel makes for its operation. The browser refuses an uncovered request before sending it, and the server refuses it before recording anything (`reservation_mismatch`). Nothing is renamed to fit.

| Quoted operation | Calls the panel makes | `covers` |
|---|---|---|
| `build_model` (empty canvas) | the build with the model tools, the corrected call after an unusable tool call, the shorter call after a cut-off answer | `edit_model`, `build_shed`, `build_footbridge`, `build_building` |
| `edit_model` (model on the canvas) | the same three | `edit_model` |
| `read_plan` (images attached) | the reading with its sheets, and its corrected call | `read_image`, `read_pdf`, `read_dxf`, `edit_model` |
| `chat` (the person chose "ask") | the answer, and its shorter call | `chat` |

The AI service names any request that offers the model tools `edit_model`, which is why a build's own calls carry that name.

**The panel's guard** (`web/src/lib/ai/spend-guard.ts`). The control is one of three states, read afresh from `GET /billing/config` for every decision (a cached answer never decides):

| State | When | What happens |
|---|---|---|
| `off` | built without billing, the AI not from the Stabileo service (a key of the person's own included), or a valid configuration with `enabled: false` | The work runs as it always did |
| `unknown` | the configuration cannot be read (network, timeout, 404, 5xx, 401, a cut body), is not valid (an unknown mode, `sandbox` not matching the mode), or is enabled live, which this line never spends | Nothing runs and nothing is charged; the next try reads the configuration again |
| `on` | a valid `test` configuration with `enabled: true` | Nothing runs without a hold |

A 404 does not show the service is off: a route, a proxy or an incomplete deploy can answer it. A backend without billing is paired with a web built without it, or answers `enabled: false`.

| Situation, control on | What happens |
|---|---|
| The estimate fails (network, 5xx, 404, sandbox only) | `unavailable`: nothing runs |
| Over a limit or over what is available | `refused`, with the reason |
| Above the threshold and the person says no | `declined`: nothing is reserved |
| Stopped while the confirmation is open | `cancelled`: nothing is reserved |
| The quote went stale | Priced again and confirmed again |
| The reservation's answer is lost | Retried once with the same key; still unknown, `uncertain`, and nothing runs |
| It ran | Hold closed `completed`; `failed` if the work failed, `cancelled` if it was stopped |
| A step's answer is lost, or the session ends mid-run | `interrupted`: the hold stays open for the same intent |
| A step is refused (409, 404) | Said at once, never retried as if the service were busy; hold closed `failed` |

**One run, one context.** The hold travels with the run: `guarded` hands the panel a `SpendRun` (hold, intent key, step counter), the panel passes it to `buildModel`, and every request of that build carries it to the transport. There is no tab-wide active hold. A request with a run goes to the sandbox route or fails (`SandboxRouteUnavailable` when the AI is a key of the person's own or no AI at all); a request without one goes as it always did. Step keys are `<intent>:<n>`, the order of the call in the run: a call retried inside the transport (a renewed session) keeps its key, and so does the same call when the intent is run again on its hold, which the server answers as a replay.

**Intents.** One key per thing the person asked for. A double click reaches the same pending outcome; a new request is a new key. After `uncertain`, `interrupted` or `unavailable` the panel keeps the intent and offers to retry it: the retry sends the same text and images under the same key, and when a reservation was asked for, looks the hold up first (`GET /reservations?idempotency_key=`): open, it runs on it with no new quote or confirmation; closed or expired, it runs nothing and says so; not found, it is priced afresh. Sending something else, opening another project or changing account lets the kept intent go, closing its hold as `cancelled` if it is still open (the server lets an abandoned hold expire otherwise).

**Every AI entry point with managed AI and the control on or unknown** (`web/src/lib/ai/__tests__/spend-route.test.ts` follows each to the transport; the server checks are in `sandbox_ai_test.exs` and `panel_intent_test.exs`):

| Entry point | Quote | Request operation | Transport |
|---|---|---|---|
| Panel: build on an empty canvas | `build_model` | `edit_model` | sandbox route, held |
| Panel: edit of the model on the canvas | `edit_model` | `edit_model` | sandbox route, held |
| Panel: fix of the solver's issues | `edit_model` | `edit_model` | sandbox route, held (confirmation and stop as any panel request) |
| Panel: ask | `chat` | `chat` | sandbox route, held |
| Panel: images attached (plans, photos) | `read_plan`, per sheet | `read_image`, and `edit_model` for its corrected call | sandbox route, held |
| AI review of results (panel and toolbar) | none | `other` | stopped in the browser: "no quote in the test environment" |
| Explanation of a diagnostic, interpretation of results | none | `other` | stopped in the browser |
| Plan reading workspace (PDF, DXF, image) and its edits | none (no confirmation there) | `read_image`, `edit_model` | stopped in the browser |
| Any managed call without a hold | — | — | stopped in the browser (`SpendNotCovered`), and refused by the sandbox route (422) if it got there |
| A key of the person's own | — | — | to that provider, as always |

The `engineering_review` quote exists, but the review calls declare `other`, so they are not run under it: renaming them would be reclassifying. Calls the sandbox stops are never sent to the usual AI route either.

| Path in the app | Overlap with a held run | Outcome |
|---|---|---|
| The panel's build, edit, fix, read or ask | One at a time per panel (`buildLoading`) | Held |
| Review, explanations, plan reading | Can start while a held build is open | Stopped before leaving (control on); never take the build's hold |
| Two browser tabs | Each has its own panel and intents | Two holds, both counted, each step charged to its own |
| Stopping during the confirmation or the run | — | Nothing reserved, or the hold closed `cancelled` |
| Another project while an intent is kept | — | The kept hold is released |
| Another account | Requests of a held run under the new session are `not_found` | Nothing charged; the old hold expires and is released |

**What this does not show.** All of this runs against the sandbox route and its simulated provider. It does not show quotes, confirmations or holds on the live AI proxy (`StabileoAi.Controllers.ProxyController`): it has none. What the proxy does have is the bound below.

## Holds while things change (sandbox policy)

| While an operation holds credits | What happens |
|---|---|
| A lot it would use expires | It expires on time; the hold keeps no right to it. The next step runs only if what is left covers it |
| A refund or a chargeback takes credits | Same: taken at once, the next step runs on what is left |
| The subscription is cancelled | Its period's credits end at the cancel instant; pack credits still pay a step |
| Two tabs | Each intent has its own hold; both count; a third that does not fit is refused |
| The operation takes longer than the hold's 30 minutes | Every step pushes the end 30 minutes on, up to 6 hours from the reservation; idle past it, the hold expires and its rest is released |
| The month changes | The reservation was judged in its month; its steps are charged and counted in the new one |
| The person changes their limits | New limits apply to new reservations; an open hold keeps its authorization |
| The response of a charged step is lost | The retry with the same step key answers the first charge and charges nothing |
| A step after the hold was cancelled, completed or ran out | Refused (`hold_closed`); its earlier steps still replay |
| A process dies after charging a step | Nothing of it remains (one transaction); the retry charges it once |

The account's available credits never go below zero in what the person sees, and every hold, step and release can be followed from the ledger (`usage` entries carry `hold:<id>` and the step key) and from the hold's events.

## Provisional product decisions in the sandbox

As decided on 2026-12-18 for the test environment; none of them enables live:

| Decision | Where it is |
|---|---|
| Included credits expire at the end of their period | Lots of a period expire at its end (`Periods`) |
| Packs survive renewal | Pack lots have no expiry |
| The credits that expire first are spent first | `CreditPolicy.spending_order`, `expiring_first` |
| `refund_expired = skip`, `refund_reach = lot_only` | `CreditPolicy.defaults("test")` |
| A pause keeps credits until their original expiry | A paused period's lot keeps its end; resuming starts a new period, which ends the earlier period's credits at its start (the general rule for periods) |
| Reversed chargebacks need manual review | Staff pair an ambiguous reversal and restore credits, each with a reason and audit-logged |
| No automatic top-up, no transfers, no conversion to money | Nothing implements them |

For the expensive cases the sandbox combines: a quote before running, reading drawings one sheet at a time as the alternative offered first, all sheets behind a quote and a confirmation, a cheaper model offered when it fits, the monthly and per-operation caps, explicit confirmation above the threshold, and cancelling before anything is spent. Nothing switches the model or the provider without saying so: the alternatives are offered, never applied by themselves. No commercial prices are set here.

## The real AI proxy: a bound per request

With `billing_enabled` on, `StabileoAi.Requests` reckons the worst case of each request before it calls OpenRouter (`StabileoAi.Bound`) and stores it on the request (`ai_requests.bound_micros`). With it off, nothing changes: the service only asks for a balance above zero, as before billing.

- **The worst case** is every byte of text as a third of a token, 5,000 tokens per image, each at the dearest price OpenRouter lists for the model, plus the longest answer the request allows, plus the markup. The price table (`StabileoAi.Models.dearest_price/1`) was read from OpenRouter's public list on 2026-12-23 and has to be updated when a price rises. What is charged is still the cost OpenRouter reports.
- **An answer longer than the balance pays is cut** (`max_completion_tokens` is lowered). When not even 1,024 tokens fit, or the request's own limit if lower, it is refused with `402 insufficient_balance` before OpenRouter is called.
- **A cut request whose cost is still being asked** keeps its bound out of what is available until the cost arrives or is given up on.
- **Caps.** `per_operation_cap_credits` and `monthly_cap_credits` of the live policy bind each request; over them the answer is `402 spend_cap_reached`. Both are unset by default.
- **One request at a time per account**, as before, under the lock on its balance: two simultaneous requests can never both count on the same credits.

It is not covered: a price above the table, and an answer whose cost OpenRouter never reports, which costs the person nothing.
