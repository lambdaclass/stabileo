# Refunds, disputes and exposure

How staff handle a refund, what the system does on its own, and what to watch. The public policy is `/refunds`; the credit rules are in `sandbox-policies.md`. `refund_reach` is still undecided in live, and nothing is sold there until staff name it.

## Kinds of request

| The person asks for | Who decides | What Stabileo does |
|---|---|---|
| To stop renewing | The person, in Plan and credits or Paddle's portal | Nothing. The period and the extra credits stay. It is not a refund. |
| To withdraw within the period their law sets | The law. Neither Stabileo nor Paddle may refuse because credits were used, unless that country's law says so | Send it to Paddle the same day, naming the country and the date of purchase. Argentina: 10 calendar days, and the person gets a code for the request within 24 hours. |
| A refund for a fault | Stabileo first, then Paddle | Reproduce the fault with what the person chose to share. If it holds, ask Paddle for the refund. |
| A refund for another reason | Paddle, at its discretion | Pass it on with the facts, without promising a result. |
| To correct a double or wrong charge | Stabileo | Check reconciliation, then refund the exact amount. |

Refusing one kind does not refuse the others. Do not ask for a project, a drawing or a conversation as proof: consumption is read from the ledger, which has amounts and no text. If the ledger does not settle it, say so in the note and resolve the doubt for the person.

## Handling one

1. Find the transaction in Admin > Monetization > Payments. Check that Paddle shows no open refund for it: the buyer can also ask Paddle.
2. Ask for the refund there, with a reason that carries no personal data. The request is recorded before Paddle is called, and a second one is refused while the first is open.
3. `sent` waits for Paddle's approval and takes no credits. `failed` means Paddle refused it, often because the buyer's own request was first. `uncertain` means no answer came: look in Paddle before anything else, and never repeat it blindly.
4. Credits move once, when Paddle's approved adjustment arrives. A refund of the whole current period also ends the subscription; a refund of an earlier period never ends the current one.
5. `refund_unrecovered` says credits had been spent. Under `lot_only` it is information: no debt is created, no other purchase is touched, nobody is charged outside Paddle, and the person keeps their account, projects and calculations.
6. Close the issue with a note of what was decided.

## Repeated refunds

A legitimate refund is never a reason to block an account, and there is no automatic block. Look at an account by hand when it has three or more approved refunds with spent credits in 90 days, or any chargeback on spent credits:

```sql
SELECT account_id, count(*) AS cases, sum(credits_unrecovered_micros) AS unrecovered_micros,
       count(*) FILTER (WHERE action = 'chargeback') AS chargebacks
FROM billing_adjustments
WHERE mode = 'live' AND status = 'approved' AND action IN ('refund', 'chargeback')
  AND credits_unrecovered_micros > 0 AND applied_at > now() - interval '90 days'
GROUP BY account_id
HAVING count(*) >= 3 OR bool_or(action = 'chargeback');
```

What staff may do, in this order: ask the person what happened, stop selling to everyone (`closed`) if the pattern spans many accounts, and withdraw the 1,500 pack. Every step is reversible and leaves the free product as it is. The query uses only what the sale already recorded; do not add device or network tracking for this.

## Watch

| Signal | Where | Act when |
|---|---|---|
| Open issues | Admin > Monetization > Reconciliation | Any `amount_mismatch`, `refund_unrecovered` or `chargeback`, the same day |
| Requests `uncertain` | Admin > Monetization > Refunds and chargebacks | Older than an hour |
| Events not applied | Admin > Monetization > Reconciliation | Any older than 15 minutes |
| Loss of the pilot | The query above, at USD 0.00703 a credit, plus Paddle's fees | It reaches the agreed cap: set sales to `closed` |
| Balance at the AI provider | The provider's own spending limit | It is the last barrier: keep it at the pilot's cap, not at the account's balance |

## Exposure

Worst cost for Stabileo when a purchase is used in full and then refunded in full: USD 8.53 for a month of Stabileo+, 4.52 for 500 credits, 12.30 for 1,500. A chargeback adds up to USD 20 each. It assumes the 50 % markup, OpenRouter's 5.5 % on loading balance, and that Paddle's fee (5 % + USD 0.50) does not come back. The markup and both fees can change; recalculate when they do.

An account may buy several packs once its included credits run out, so the cap has to be on the total, not on the number of accounts.

## Changing the price

The terms promise 30 days' notice. A price version is never edited, and subscriptions stay on theirs until moved on purpose, so a new version changes nothing for them by itself. Before moving anyone: send the notice to each active subscriber with the date, the old and the new amount and how to cancel; record when it was sent; and wait the 30 days. There is no automatic notice: without that record, do not move them.
