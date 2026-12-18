# Sandbox credit policies

The test mode (Paddle Sandbox and the simulator) runs these provisional rules. They are defaults of `StabileoAi.CreditPolicy.defaults("test")`, and staff can change them for the sandbox only. Live keeps its own defaults. Nothing in the code turns them on for live, and live changes are refused while live billing is off. These are rules for testing, not approved commercial terms.

| Rule | Sandbox | Live default |
|---|---|---|
| `refund_reach` | `lot_only` | `lot_then_balance` |
| `refund_expired` | `skip` | `include` |
| Credit packs at a renewal | kept (packs never end with a period) | same |
| A pause | the period's credits last until their original end | same |
| A reversed chargeback | raises `chargeback_reversed`; credits come back only when staff restore them | same |
| An immediate cancel (`end_period_credits_on_immediate_cancel`) | the period's credits end at the cancel instant | same |

## What each one does

**`refund_reach = lot_only`.** A refund or chargeback takes credits back only from the purchase it refunds, and only what is still in it.

- What was already spent is not taken from other purchases. It is recorded on the adjustment (`credits_unrecovered_micros`) and raised once as a `refund_unrecovered` issue for staff to review.
- The account is never left with a negative balance by a refund, and a pack bought later is never touched.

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
| Buy a pack, spend it, ask for a refund, repeat | Every case raises `refund_unrecovered` for review. Refunds are requested by staff, not self-service. | A cap on refunds per account; refusing refunds of spent packs in the terms. |
| Subscribe, spend the month, cancel at once, ask for a refund | The immediate cancel ends what is left. Spent credits are raised for review. | A rule that monthly refunds are prorated by use. |
| Spend, then file a chargeback | The chargeback takes what is left and raises the rest. | Blocking AI use while a chargeback is open (`chargeback_warning` already raises an issue). |
| Many accounts, each with welcome or promo credits | Not related to these rules. | Limits on welcome credits per payer. |
| Rely on a pause to stretch a month | The credits still end at the original date. | None needed. |

The terms (`_docs/21/legales-borradores.md`) have to say what a refund means for spent credits before any of this applies to live.
