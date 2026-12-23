defmodule StabileoBilling.Periods do
  @moduledoc """
  A subscription's billing periods as the credits know them. Every grant a period makes is keyed
  `provider:subscription:start:end` (unix seconds), and a plan change adds `:change:<transaction>`, so
  a grant says which period it belongs to without a join. A grant is a lot once its period has
  started, and a scheduled grant (`StabileoAi.Ledger.grant_from/5`) while it has not: a payment
  received early never makes the next period spendable before it starts.

  Periods are ordered by when they start. A period ends the grants of the periods that started
  before it, at its own start and never earlier, and never touches one that starts after it. A
  late renewal of a period that a later one already follows ends where that later one starts, so
  it cannot outlive it.

  A cancellation takes effect at its instant (`canceled_at`), whatever the order notifications
  come in: no period that starts at or after it is granted, and, with the policy
  `end_period_credits_on_immediate_cancel`, nothing granted outlives it.

  Plan changes inside a period grant what the period is owed as the plan stood after each change,
  kept at its highest: a downgrade takes nothing back, an upgrade adds the prorated difference, and
  the total is the same whatever order the changes are applied in.
  """

  import Ecto.Query

  alias StabileoAi.{CreditPolicy, Ledger}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{AiBalance, AiCreditLot, AiScheduledGrant, BillingSubscription}

  @source "billing_subscription_period"

  def source, do: @source

  def key(provider, subscription, %DateTime{} = start, %DateTime{} = finish),
    do: "#{provider}:#{subscription}:#{DateTime.to_unix(start)}:#{DateTime.to_unix(finish)}"

  def change_key(base_key, transaction), do: base_key <> ":change:" <> transaction

  @doc "The period a key names: `{start, end}`, or nil for a key of another shape."
  def decode(source_id) when is_binary(source_id) do
    with [_provider, _sub, start, finish | _rest] <- String.split(source_id, ":"),
         {start, ""} <- Integer.parse(start),
         {finish, ""} <- Integer.parse(finish) do
      {DateTime.from_unix!(start), DateTime.from_unix!(finish)}
    else
      _ -> nil
    end
  end

  def decode(_source_id), do: nil

  def change?(source_id), do: String.contains?(source_id, ":change:")

  @doc """
  The grants of one subscription, in force (`:lot`) or waiting for their start (`:scheduled`), each
  with its period, what it granted and when it ends.
  """
  def grants(%AiBalance{} = balance, provider, subscription) do
    prefix = like_prefix("#{provider}:#{subscription}:")

    Enum.flat_map(in_force(balance, prefix) ++ waiting(balance, prefix), fn g ->
      case decode(g.source_id) do
        {start, finish} -> [Map.merge(g, %{start: start, finish: finish})]
        nil -> []
      end
    end)
  end

  defp in_force(%AiBalance{account_id: account_id, mode: mode}, prefix) do
    from(l in AiCreditLot,
      where:
        l.account_id == ^account_id and l.mode == ^mode and l.source_type == @source and
          like(l.source_id, ^prefix)
    )
    |> Repo.all()
    |> Enum.map(
      &%{
        state: :lot,
        source_id: &1.source_id,
        granted: &1.granted_micros,
        expires_at: &1.expires_at,
        open: &1.remaining_micros > 0
      }
    )
  end

  defp waiting(%AiBalance{account_id: account_id, mode: mode}, prefix) do
    from(g in AiScheduledGrant,
      where:
        g.account_id == ^account_id and g.mode == ^mode and g.lot_source_type == @source and
          g.status == "scheduled" and like(g.lot_source_id, ^prefix)
    )
    |> Repo.all()
    |> Enum.map(
      &%{
        state: :scheduled,
        source_id: &1.lot_source_id,
        granted: &1.amount_micros,
        expires_at: &1.lot_expires_at,
        open: true,
        grant: &1
      }
    )
  end

  @doc """
  Ends at `start` the grants of the subscription's periods that started before `start`. A future
  `start` only sets their end: they stay spendable until then.
  """
  def end_earlier(%AiBalance{} = balance, provider, subscription, %DateTime{} = start) do
    ids =
      for g <- grants(balance, provider, subscription),
          g.open,
          DateTime.compare(g.start, start) == :lt,
          do: g.source_id

    if ids != [], do: Ledger.end_lots(balance, @source, ids, start)
    length(ids)
  end

  @doc """
  When credits of the period starting at `start` must end: their own end, or the start of the next
  period already known, whichever comes first.
  """
  def end_of(
        %AiBalance{} = balance,
        provider,
        subscription,
        %DateTime{} = start,
        %DateTime{} = finish
      ) do
    later =
      for g <- grants(balance, provider, subscription),
          DateTime.compare(g.start, start) == :gt,
          do: g.start

    Enum.min([finish | later], DateTime)
  end

  @doc """
  The instant a subscription's cancellation took effect, or nil while it is not canceled. Paddle
  sends a canceled subscription without a period; `canceled_at` is kept as it came.
  """
  def canceled_at(%BillingSubscription{status: "canceled", canceled_at: %DateTime{} = at}), do: at
  def canceled_at(_subscription), do: nil

  @doc """
  What a cancellation at `at` leaves of a grant for a period from `start` that would end at `ends`:
  `:none` when the period starts at or after it, otherwise `{:ends, at}`, `at` itself under the
  immediate-cancel policy.
  """
  def under_cancel(nil, _mode, _start, ends), do: {:ends, ends}

  def under_cancel(%DateTime{} = at, mode, start, ends) do
    cond do
      DateTime.compare(start, at) != :lt ->
        :none

      CreditPolicy.get("end_period_credits_on_immediate_cancel", mode) == true ->
        {:ends, earliest(ends, at)}

      true ->
        {:ends, ends}
    end
  end

  @doc """
  Applies a cancellation at `at` to what the subscription already has: grants waiting to start at
  or after it are closed, and, under the immediate-cancel policy, the others end at `at` at the
  latest. Running it again changes nothing.
  """
  def cancel(%AiBalance{} = balance, provider, subscription, %DateTime{} = at) do
    all = grants(balance, provider, subscription)

    all
    |> Enum.filter(&(&1.state == :scheduled and DateTime.compare(&1.start, at) != :lt))
    |> Enum.map(& &1.grant)
    |> Ledger.close_scheduled("canceled")

    if CreditPolicy.get("end_period_credits_on_immediate_cancel", balance.mode) == true do
      ids = for g <- all, g.open, do: g.source_id
      if ids != [], do: Ledger.end_lots(balance, @source, ids, at)
    end

    :ok
  end

  @doc """
  What a period is owed after its plan changes. `segments` are `{from, credits_micros}` sorted by
  `from`, the first being the period's own start and plan. Each prefix assumes the plan it ends on
  runs to the period's end; the period is owed the most any prefix gives, never less than the plan
  it started with.
  """
  def owed(segments, %DateTime{} = start, %DateTime{} = finish) do
    total = max(1, DateTime.diff(finish, start))

    segments
    |> Enum.with_index()
    |> Enum.map(fn {{from, credits}, k} ->
      before =
        segments
        |> Enum.take(k)
        |> Enum.zip(Enum.drop(segments, 1) |> Enum.take(k))
        |> Enum.map(fn {{a, c}, {b, _}} -> div(c * clamp(DateTime.diff(b, a), total), total) end)
        |> Enum.sum()

      before + div(credits * clamp(DateTime.diff(finish, from), total), total)
    end)
    |> Enum.max(fn -> 0 end)
  end

  @doc "Credits already granted for a period, in force or waiting: its own and its plan changes'."
  def granted(%AiBalance{} = balance, provider, subscription, base_key) do
    balance
    |> grants(provider, subscription)
    |> Enum.filter(
      &(&1.source_id == base_key or String.starts_with?(&1.source_id, base_key <> ":change:"))
    )
    |> Enum.map(& &1.granted)
    |> Enum.sum()
  end

  defp earliest(nil, other), do: other
  defp earliest(at, other), do: Enum.min([at, other], DateTime)

  defp like_prefix(text), do: String.replace(text, ~r/[\\%_]/, "\\\\\\0") <> "%"

  defp clamp(seconds, total), do: seconds |> max(0) |> min(total)
end
