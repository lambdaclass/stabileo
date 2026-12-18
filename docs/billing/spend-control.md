# Spending control

The economics simulation (`_docs/21/02`) found that, with a frontier model, reading a large set of drawings can cost more than a whole month of Pro credits. Spending control lets the person see that before it happens, choose a cheaper way, and never be charged twice for one click.

Everything below runs in the sandbox (`test` mode), behind the build-time `billing` switch and the runtime `billing_enabled`. The real AI service does not read holds or limits yet (see "What is left"), and the missing-cost policy is unchanged.

## What the person sees: the Consumo tab

| Part | What it does |
|---|---|
| Figures | Available (balance less what is set aside), set aside, and spent this month against the monthly cap |
| Warnings | Before running short: common operations whose expensive case (p95) no longer fits, monthly cap near (80 %) or reached, credits expiring within 7 days |
| What it costs | For an operation, a model and a number of sheets: the typical and the expensive case in credits (p50–p95, rounded up), labeled "medido" or "estimado" |
| When it does not fit | Why (per-operation cap, monthly cap, not enough available) and cheaper ways: another model, one sheet at a time, one element instead of a whole review, one question instead of a conversation |
| Confirmation | Above a threshold (100 credits by default) it asks first, with the most the operation can use |
| Try it | Sets the expensive case aside, uses the typical amount, releases the rest. In the sandbox no AI is called |
| Limits | Confirmation threshold, most per operation, most per month: the policy's defaults, or the person's own |
| History | Added, set aside, used, released, expired, taken back, restored, with the operation it belongs to |

## How it works

**Holds** (`StabileoAi.Holds`, `ai_credit_holds`):

- A hold sets credits aside for one operation without taking them from the balance. It only lowers what is available.
- Using a hold posts ordinary `usage` entries, one per step key, and never more than was held.
- Releasing a hold, or its 30 minutes running out, frees what was left.

**Idempotency.** There is one hold per account, mode and idempotency key, enforced by a unique index:

- A double click, a retry after a lost answer, or concurrent requests reach the same hold.
- The app uses one key per intent and starts a new one when the operation changes.

**Estimates** (`StabileoBilling.Estimates`):

- They are measured from the last 30 days of real requests of the operation once there are 20 with a reported cost.
- Until then they come from the assumed table of the simulation (intermediate model) and say so.
- Model tiers scale them: economy ×0.1, advanced ×4.8, from the simulation's price ratio.

**Limits** (`ai_spend_limits`):

- The policy defaults are `confirm_above_credits`, `per_operation_cap_credits` and `monthly_cap_credits`.
- An account's own values replace them.

**API:** `/api/v1/billing/spend`, plus `/limits`, `/estimates`, `/reservations`, `/reservations/:id/consume`, `/reservations/:id/release` and `/history`.

- 409 `confirmation_required`;
- 422 `spend_refused` with the reason and the alternatives;
- 422 `insufficient_credits` and `over_reservation`;
- 403 `spend_controls_sandbox_only` outside the sandbox.

## What is left (integration, not built here)

- **The AI service reading holds.** The proxy would take a reservation id (`X-Stabileo-AI-Reservation`) and charge the hold instead of the free balance.
  - Until then, holds and limits guide and confirm, but do not stop a request.
  - This touches the AI service shared with the AI chain, so it waits for coordination.
- **The AI panel.** `billing/f-ai-spend-guard`, a branch on top of #2931, adds `lib/ai/spend-guard.ts`: estimate → confirm → reserve → run → release, with one key per intent.
  - Outside the sandbox it gets out of the way, so it never blocks a real request.
  - It is not wired into the AI drawer: that is Claude 1's code.

## Product options for the expensive cases (to decide)

| Option | Effect | Cost |
|---|---|---|
| Read drawings one sheet at a time by default, with "all sheets" behind a confirmation | The typical reading fits any plan; the large one is a deliberate choice | One more step for large sets |
| Default model per operation (economy for readings and corrections, advanced only on request) | Readings cost about a tenth | Quality to be checked per operation |
| A reading allowance in Pro (for example N sheets a month outside credits) | Predictable for the person | Stabileo carries the cost of heavy readers |
| A separate pack or price for large readings | The heavy case pays for itself | One more thing to sell and explain |
| Keep credits as they are, and rely on the estimate, the confirmation and the caps | Nothing changes in the offer | The person meets the cost before paying it, but can still run out mid-month |

The sandbox already supports the last option fully, and the first two only need a default changed in the app.
