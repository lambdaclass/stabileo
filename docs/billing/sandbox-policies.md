# Sandbox credit policies

The test mode (Paddle Sandbox and the simulator) runs these provisional rules. They are defaults of `StabileoAi.CreditPolicy.defaults("test")`, and staff can change them for the sandbox only. Live keeps its own defaults. Live changes are refused while live billing is off. These are rules for testing, not approved commercial terms.

| Rule | Sandbox | Live default |
|---|---|---|
| `refund_reach` | `lot_only` | undecided: nothing is sold until staff name one |
| `tax_category` | `standard` | undecided: `standard` or `saas`, the category Paddle taxes the products under |
| `refund_expired` | `skip` | same |
| `top_ups` | `plan_exhausted` | same (the launch rule) |
| Credit packs at a renewal | kept (packs never end with a period) | same |
| A pause | the period's credits last until their original end | same |
| A reversed chargeback | raises `chargeback_reversed`; credits come back only when staff restore them | same |
| An immediate cancel (`end_period_credits_on_immediate_cancel`) | the period's credits end at the cancel instant | same |

## A rule nobody has decided

`CreditPolicy.undecided(mode)` lists the rules of a mode that still need a decision; live starts with `refund_reach` and `tax_category`. While the list is not empty no checkout opens (`409`, "Nothing is sold until the pending credit rules are decided"), and the admin overview carries it as `live_undecided`. Editing another rule does not decide it: someone has to name one of its values. Payments, webhooks, reconciliation and refunds of what was already sold keep working, and a refund that arrives while it is undecided follows `lot_only`: it takes what is left of its purchase and raises the rest.

## Stopping sales

Close them in Admin > Monetization > Policy and access > New purchases (`closed`; `staff` leaves them to accounts with a billing role). Withdrawing a price in the catalog stops that one alone. New purchases are refused, while subscribers still renew, cancel and get refunds. Turning `billing_enabled` off is not the way: notifications and reconciliation keep running, but subscribers can no longer cancel in the app, AI requests stop being bounded by the balance, and the one-time top-ups reopen if `ai_purchases_enabled` is on. A checkout opened before can still be paid, and is granted.

## What each one does

**`top_ups = plan_exhausted`.** The launch rule: a credit pack is sold only to a live Stabileo+ whose included credits ran out. `StabileoBilling.Eligibility` decides it for the checkout (when it opens and when an open one is reused, under the account's lock) and for every screen, with a reason code: `plan_required` or `included_credits_left`.

- Included credits are what is left of the subscription lots in force, minus what open holds set aside; below one credit they count as run out. Packs, promotions and grants still to start never count.
- A pack already paid is always granted, even if the rule stopped allowing it before the payment arrived.
- Still undecided, and exposed as `pending_decisions: ["top_up_while_canceling"]`: whether someone with a cancellation scheduled may top up. Until decided they follow the rule above.
- `top_ups = anyone` is the lab policy the first sandbox purchases were made under (a pack without Stabileo+); with it `packs_require_plan` still decides. The review demo sets it as its first step, and the tests that reproduce that flow declare it (`StabileoBilling.DataCase.lab_top_ups/0`). `top_ups = plan` asks only for a live Stabileo+.

**`refund_reach = lot_only`.** A refund or chargeback takes credits back only from the purchase it refunds, and only what is still in it.

- What was already spent is not taken from other purchases. It is recorded on the adjustment (`credits_unrecovered_micros`) and raised once as a `refund_unrecovered` issue for staff to review.
- The account is never left with a negative balance by a refund, and a pack bought later is never touched.

**A plan refunded in full ends.** When refunds of the current period's payment add up to its whole price, Stabileo cancels the subscription at the provider at once (`Workers.CancelRefunded`), whoever asked for the refund. Otherwise it would renew and charge again. Credit packs are kept. A partial refund, a refund of an earlier period and a chargeback leave the plan as it is.

**`refund_expired = skip`.** A refund never takes back credits that expired unused. Without this rule, refunding an expired month would charge the account for credits it could never use.

**A grant still waiting for its period** (a renewal paid early) is lowered or closed by a refund before it starts. It is never posted.

**A reversed chargeback** gives nothing back on its own. Staff restore it once, through `POST /api/v1/admin/billing/adjustments/:id/restore`, with a reason:

- the restoration is audit-logged;
- it is one ledger entry of kind `chargeback_reversal`;
- its lot ends when the purchase's own lot ended;
- asking again changes nothing.

## Economic consequences

| Situation | Consequence for Stabileo |
|---|---|
| Buy, spend everything, get refunded | Stabileo refunds the money and has already paid the AI provider for the spent credits. Loss: the provider cost of what was spent (with the current markup, about 2/3 of the credits' price), plus the provider's fee if it is not returned. Under `lot_then_balance` it would instead become a debt against future purchases. |
| Refund of a month that expired unused | No credits to take back, and none taken. The refund costs the price only; there was no AI cost. |
| A pack bought after a refunded purchase | Untouched. Under `lot_then_balance` it would pay for the refunded purchase's spent credits. |
| Chargeback on a spent purchase | The same as a refund, plus the chargeback fee. The unrecovered part waits for review. |
| Chargeback reversed by the bank | Money comes back to Stabileo; credits come back only after review, so a mistaken restore cannot happen automatically. |
| Paused subscription | The paid period's credits stay usable until their end. No new period is billed while paused. A resume starts a new period, which ends the old one's credits at its start. |

## Possible abuses, and what limits them

| Abuse | Limit today | What else would close it (not built) |
|---|---|---|
| Buy a pack, spend it, ask for a refund, repeat | Every case raises `refund_unrecovered` for review. The app has no refund button; the buyer can ask Stabileo or Paddle. | Review by hand (`refunds-and-risk.md`). Refusing by rule would break the withdrawal rights some countries give. |
| Subscribe, spend the month, cancel at once, ask for a refund | The immediate cancel ends what is left. Spent credits are raised for review. | The same review. Where the law allows charging for what was used, that is Paddle's decision with the buyer. |
| Spend, then file a chargeback | The chargeback takes what is left and raises the rest. | Blocking AI use while a chargeback is open (`chargeback_warning` already raises an issue). |
| Many accounts, each with welcome or promo credits | Not related to these rules. | Limits on welcome credits per payer. |
| Rely on a pause to stretch a month | The credits still end at the original date. | None needed. |

The public refund policy says an approved refund removes only the unused credits of that purchase, which is `lot_only`. Choosing another rule for live means changing that text first.
