defmodule StabileoBilling.Metrics do
  @moduledoc """
  The business in numbers, for one mode and one period `[from, to)`. Money is in the minor unit and
  grouped by currency, never converted. `test` and `live` are never added together: the AI
  provider's cost is always real, so in `test` the margin is set against an estimate of what the
  credits spent in that mode would have cost, never against real spending. Every figure is defined
  in `specs/services/billing.md` (Metrics).
  """

  import Ecto.Query

  alias StabileoRepo.Repo

  alias StabileoRepo.Schemas.{
    Account,
    AiLedgerEntry,
    AiRequest,
    BillingAdjustment,
    BillingEvent,
    BillingPrice,
    BillingSubscription,
    BillingTransaction
  }

  @paying ~w(active past_due)

  def compute(mode, from, to) do
    money = money(mode, from, to)
    paying = paying_accounts(mode, to)
    credits = credits(mode, from, to)
    estimate = credits_cost_estimate(credits.used_micros)

    %{
      mode: mode,
      from: from,
      to: to,
      mrr: mrr(mode, to),
      arr: mrr(mode, to) |> Map.new(fn {currency, amount} -> {currency, amount * 12} end),
      paying_accounts: paying,
      new_subscribers: count_subs(mode, :started_at, from, to),
      cancellations: count_subs(mode, :canceled_at, from, to),
      churn_rate: churn(mode, from, to),
      conversion_rate: conversion(mode, from, to),
      arpu: arpu(money.subscription_net, paying),
      money: money,
      failed_payments: failed_payments(mode, from, to),
      refunds: adjustments(mode, "refund", from, to),
      chargebacks: adjustments(mode, "chargeback", from, to),
      credits: credits,
      consumption: consumption(mode, from, to),
      ai_cost_real_micros: ai_cost(from, to),
      credits_cost_estimate_micros: estimate,
      contribution_margin_estimate:
        Map.new(money.earnings, fn {currency, cents} ->
          {currency, if(currency == "USD", do: cents - div(estimate, 10_000))}
        end),
      settled: nil,
      provider_pending_balance: nil
    }
  end

  defp mrr(mode, at) do
    from(s in BillingSubscription,
      join: p in BillingPrice,
      on: p.id == s.price_id,
      where: s.mode == ^mode and s.status in @paying and s.started_at <= ^at,
      select: {p.currency, p.unit_amount, p.interval, p.interval_count}
    )
    |> Repo.all()
    |> Enum.group_by(&elem(&1, 0), fn
      {_c, amount, "year", n} -> div(amount, 12 * n)
      {_c, amount, _month, n} -> div(amount, n)
    end)
    |> Map.new(fn {currency, amounts} -> {currency, Enum.sum(amounts)} end)
  end

  defp paying_accounts(mode, at) do
    Repo.one(
      from(s in BillingSubscription,
        where: s.mode == ^mode and s.status in @paying and s.started_at <= ^at,
        select: count(s.account_id, :distinct)
      )
    )
  end

  defp count_subs(mode, field, from, to) do
    Repo.one(
      from(s in BillingSubscription,
        where: s.mode == ^mode and field(s, ^field) >= ^from and field(s, ^field) < ^to,
        select: count(s.id)
      )
    )
  end

  defp churn(mode, from, to) do
    at_start =
      Repo.one(
        from(s in BillingSubscription,
          where:
            s.mode == ^mode and s.started_at < ^from and
              (is_nil(s.canceled_at) or s.canceled_at >= ^from),
          select: count(s.id)
        )
      )

    if at_start > 0, do: Float.round(count_subs(mode, :canceled_at, from, to) / at_start, 4)
  end

  defp conversion(mode, from, to) do
    created =
      Repo.one(
        from(a in Account,
          where: a.inserted_at >= ^from and a.inserted_at < ^to,
          select: count(a.id)
        )
      )

    converted =
      Repo.one(
        from(a in Account,
          join: t in BillingTransaction,
          on: t.account_id == a.id,
          where:
            a.inserted_at >= ^from and a.inserted_at < ^to and t.mode == ^mode and
              t.status == "completed" and
              t.billed_at < ^to,
          select: count(a.id, :distinct)
        )
      )

    if created > 0, do: Float.round(converted / created, 4)
  end

  defp money(mode, from, to) do
    rows =
      Repo.all(
        from(t in BillingTransaction,
          where:
            t.mode == ^mode and t.status == "completed" and t.billed_at >= ^from and
              t.billed_at < ^to,
          group_by: [t.currency, t.kind],
          select: %{
            currency: t.currency,
            kind: t.kind,
            count: count(t.id),
            billed: type(sum(t.total), :integer),
            tax: type(sum(t.tax), :integer),
            discount: type(sum(t.discount), :integer),
            fee: type(sum(coalesce(t.fee, 0)), :integer),
            earnings: type(sum(coalesce(t.earnings, 0)), :integer)
          }
        )
      )

    by = fn pick, keep ->
      rows
      |> Enum.filter(keep)
      |> Enum.group_by(& &1.currency, pick)
      |> Map.new(fn {c, l} -> {c, Enum.sum(l)} end)
    end

    all = fn _ -> true end
    subscription? = &String.starts_with?(&1.kind, "subscription_")

    %{
      transactions: Enum.sum(Enum.map(rows, & &1.count)),
      billed: by.(& &1.billed, all),
      sales: by.(&(&1.billed - &1.tax), all),
      tax: by.(& &1.tax, all),
      discounts: by.(& &1.discount, all),
      fees: by.(& &1.fee, all),
      earnings: by.(& &1.earnings, all),
      subscription_net: by.(&(&1.billed - &1.tax), subscription?),
      pack_net: by.(&(&1.billed - &1.tax), &(&1.kind == "credit_pack"))
    }
  end

  defp arpu(net, paying) when paying > 0,
    do: Map.new(net, fn {c, amount} -> {c, div(amount, paying)} end)

  defp arpu(_net, _paying), do: %{}

  defp failed_payments(mode, from, to) do
    Repo.one(
      from(e in BillingEvent,
        where:
          e.mode == ^mode and e.event_type == "transaction.payment_failed" and
            e.inserted_at >= ^from and
            e.inserted_at < ^to,
        select: count(e.id)
      )
    )
  end

  defp adjustments(mode, action, from, to) do
    rows =
      Repo.all(
        from(a in BillingAdjustment,
          where:
            a.mode == ^mode and a.action == ^action and a.status == "approved" and
              a.inserted_at >= ^from and
              a.inserted_at < ^to,
          group_by: a.currency,
          select: {a.currency, count(a.id), type(sum(a.amount), :integer)}
        )
      )

    %{
      count: rows |> Enum.map(&elem(&1, 1)) |> Enum.sum(),
      amount: Map.new(rows, fn {c, _n, a} -> {c, a} end)
    }
  end

  defp credits(mode, from, to) do
    sums =
      Repo.all(
        from(e in AiLedgerEntry,
          where: e.mode == ^mode and e.inserted_at >= ^from and e.inserted_at < ^to,
          group_by: e.kind,
          select: {e.kind, type(sum(e.amount_micros), :integer)}
        )
      )
      |> Map.new()

    granted =
      ~w(signup_grant admin_grant purchase subscription_grant promo_grant compensation)
      |> Enum.map(&max(0, Map.get(sums, &1, 0)))
      |> Enum.sum()

    %{
      granted_micros: granted,
      used_micros: -Map.get(sums, "usage", 0),
      expired_micros: -Map.get(sums, "expiry", 0),
      reversed_micros: -(Map.get(sums, "refund", 0) + Map.get(sums, "chargeback", 0)),
      by_kind: sums
    }
  end

  defp consumption(mode, from, to) do
    per_account =
      Repo.all(
        from(e in AiLedgerEntry,
          where:
            e.mode == ^mode and e.kind == "usage" and e.inserted_at >= ^from and
              e.inserted_at < ^to,
          group_by: e.account_id,
          select: type(fragment("-SUM(?)", e.amount_micros), :integer)
        )
      )
      |> Enum.sort()

    %{
      accounts: length(per_account),
      average_micros:
        if(per_account == [], do: 0, else: div(Enum.sum(per_account), length(per_account))),
      p50_micros: percentile(per_account, 0.5),
      p90_micros: percentile(per_account, 0.9),
      p99_micros: percentile(per_account, 0.99)
    }
  end

  defp ai_cost(from, to) do
    Repo.one(
      from(r in AiRequest,
        where: r.inserted_at >= ^from and r.inserted_at < ^to,
        select: type(sum(r.provider_cost_micros), :integer)
      )
    ) || 0
  end

  defp credits_cost_estimate(used_micros) do
    markup = StabileoRepo.Features.ai_markup_percent()
    div(used_micros * 100, 100 + markup)
  end

  @doc "Nearest-rank percentile of a sorted list; nil when empty."
  def percentile([], _p), do: nil

  def percentile(sorted, p) do
    index = max(0, ceil(p * length(sorted)) - 1)
    Enum.at(sorted, index)
  end
end
