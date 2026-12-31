defmodule StabileoBilling.Eligibility do
  @moduledoc """
  Whether an account may buy a top-up (a credit pack) now, and why not, decided in one place for
  the checkout and for every screen that offers one. The rule is the `top_ups` credit policy:

  - `plan_exhausted`, the launch rule: a live Stabileo+ subscription whose included credits ran out.
    What is left of them is the remaining of the subscription lots in force minus what open holds
    set aside (holds spend the soonest-expiring credits, which are the period's), and they count as
    run out below one credit. Packs, promotions and grants still to start do not count.
  - `plan`: a live Stabileo+ subscription.
  - `anyone`: the lab policy, where `packs_require_plan` still decides.

  A pack already paid is always granted: this only decides whether a checkout opens. Answers a map
  with `allowed`, a `reason` code when not, the figures behind it and the decisions still pending
  (credits bought while a cancellation is scheduled follow the rule above until decided).
  """

  import Ecto.Query

  alias StabileoAi.{CreditPolicy, Holds, Ledger}
  alias StabileoBilling.Checkout
  alias StabileoRepo.{Clock, Repo}
  alias StabileoRepo.Schemas.{AiBalance, AiCreditLot}

  def top_up(account_id, mode) do
    rule = CreditPolicy.get("top_ups", mode)
    sub = Checkout.live_subscription(account_id, mode)
    quota = quota(account_id, mode)

    {allowed, reason} = decide(rule, mode, sub, quota)

    %{
      allowed: allowed,
      reason: reason,
      rule: rule,
      plan: plan(sub),
      quota: quota,
      pending_decisions:
        if(sub && sub.cancel_at_period_end, do: ["top_up_while_canceling"], else: [])
    }
  end

  defp decide("plan_exhausted", _mode, nil, _quota), do: {false, "plan_required"}

  defp decide("plan_exhausted", _mode, _sub, %{left_micros: left}) do
    if left < StabileoBilling.credit_micros(),
      do: {true, nil},
      else: {false, "included_credits_left"}
  end

  defp decide("plan", _mode, nil, _quota), do: {false, "plan_required"}
  defp decide("plan", _mode, _sub, _quota), do: {true, nil}

  defp decide("anyone", mode, sub, _quota) do
    if CreditPolicy.get("packs_require_plan", mode) and is_nil(sub),
      do: {false, "plan_required"},
      else: {true, nil}
  end

  defp quota(account_id, mode) do
    now = Clock.utc_now()

    included =
      Repo.one(
        from(l in AiCreditLot,
          where:
            l.account_id == ^account_id and l.mode == ^mode and l.origin == "subscription" and
              l.remaining_micros > 0 and (is_nil(l.expires_at) or l.expires_at > ^now),
          select: coalesce(sum(l.remaining_micros), 0)
        )
      )
      |> to_int()

    balance = Repo.get_by(AiBalance, account_id: account_id, mode: mode)
    held = if balance, do: Holds.held(balance), else: 0
    available = Ledger.balance(account_id, mode) - held

    %{
      included_left_micros: included,
      held_micros: held,
      left_micros: max(0, min(included - held, available)),
      balance_micros: Ledger.balance(account_id, mode)
    }
  end

  defp plan(nil), do: nil

  defp plan(sub),
    do: %{
      status: sub.status,
      current_period_end: sub.current_period_end,
      cancel_at_period_end: sub.cancel_at_period_end,
      product: sub.price && sub.price.product && sub.price.product.key
    }

  defp to_int(%Decimal{} = d), do: Decimal.to_integer(d)
  defp to_int(n) when is_integer(n), do: n
end
