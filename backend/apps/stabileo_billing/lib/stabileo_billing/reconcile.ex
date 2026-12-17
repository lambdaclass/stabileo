defmodule StabileoBilling.Reconcile do
  @moduledoc """
  Brings Stabileo in line with the provider for what notifications missed: events stored but not
  applied, checkouts left open, transactions Stabileo never heard of, and subscriptions whose state
  drifted. Everything found is applied through `StabileoBilling.Fulfillment`, so a second run, or a
  run racing a notification, changes nothing more. What cannot be applied becomes an issue.
  """

  import Ecto.Query

  require Logger

  alias StabileoBilling.{Checkout, Events, Fulfillment, Issues}
  alias StabileoBilling.Paddle.Payload
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{BillingSubscription, BillingTransaction}

  @lookback_s 3 * 86_400

  def run do
    case StabileoBilling.provider() do
      nil -> {:ok, %{skipped: true}}
      provider -> {:ok, run(provider)}
    end
  end

  def run(provider) do
    events = Enum.count(Events.stuck(), &match?({:ok, _}, Events.process(&1)))
    Enum.each(Checkout.stale_open(), &Checkout.sync/1)
    {transactions, missing} = transactions(provider)
    subscriptions = subscriptions(provider)

    %{
      events_applied: events,
      transactions_seen: transactions,
      transactions_recovered: missing,
      subscriptions_checked: subscriptions
    }
  end

  defp transactions(provider) do
    since = DateTime.add(DateTime.utc_now(), -@lookback_s)

    case provider.list_transactions(since) do
      {:ok, list} ->
        recovered =
          list
          |> Enum.map(&Payload.transaction/1)
          |> Enum.filter(&match?({:ok, %{status: "completed"}}, &1))
          |> Enum.count(fn {:ok, txn} -> recover(provider, txn) end)

        {length(list), recovered}

      {:error, reason} ->
        Logger.warning("billing reconciliation: transactions not listed: #{inspect(reason)}")
        {0, 0}
    end
  end

  defp recover(provider, txn) do
    known =
      Repo.one(
        from(t in BillingTransaction,
          where:
            t.provider == ^provider.name() and t.mode == ^provider.mode() and
              t.external_id == ^txn.external_id,
          select: t.credits_granted_micros
        )
      )

    known in [nil, 0] and recovered?(provider, txn)
  end

  defp recovered?(provider, txn) do
    case Repo.transaction(fn -> apply_or_rollback(provider, txn) end) do
      {:ok, row} ->
        row.credits_granted_micros > 0

      {:error, reason} ->
        Issues.open(
          provider.name(),
          provider.mode(),
          "missing_local",
          "transaction",
          txn.external_id,
          nil,
          %{
            error: inspect(reason)
          }
        )

        false
    end
  end

  defp apply_or_rollback(provider, txn) do
    case Fulfillment.apply_transaction(provider.name(), provider.mode(), txn) do
      {:ok, row} -> row
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  defp subscriptions(provider) do
    local =
      Repo.all(
        from(s in BillingSubscription,
          where:
            s.provider == ^provider.name() and s.mode == ^provider.mode() and
              s.status in ^BillingSubscription.live_statuses()
        )
      )

    Enum.each(local, &check_subscription(provider, &1))
    length(local)
  end

  defp check_subscription(provider, sub) do
    with {:ok, raw} <- provider.get_subscription(sub.external_id),
         {:ok, remote} <- Payload.subscription(raw),
         {:ok, {:ok, saved}} <-
           Repo.transaction(fn ->
             Fulfillment.apply_subscription(provider.name(), provider.mode(), remote)
           end) do
      drift(provider, sub, saved, remote)
    else
      error ->
        Logger.warning(
          "billing reconciliation: subscription #{sub.external_id}: #{inspect(error)}"
        )
    end
  end

  defp drift(_provider, _sub, %{status: status}, %{status: status}), do: :ok

  defp drift(provider, sub, saved, remote) do
    Issues.open(
      provider.name(),
      provider.mode(),
      "state_mismatch",
      "subscription",
      sub.external_id,
      sub.account_id,
      %{
        local: saved.status,
        provider: remote.status
      }
    )
  end
end
