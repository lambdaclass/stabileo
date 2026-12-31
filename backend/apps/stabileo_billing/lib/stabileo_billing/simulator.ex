defmodule StabileoBilling.Simulator do
  @moduledoc """
  The simulated provider's controls, for demos and tests: pay a checkout with a test card, bill the
  next period, recover a declined renewal, refund, dispute, deliver held notifications, and spend
  test credits the way an AI request would. Available only while the deployment runs the simulator,
  whose mode is always `test`; spending here never reaches an AI provider.
  """

  alias StabileoAi.Ledger
  alias StabileoBilling.Providers.Simulated
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, BillingOrder, BillingSubscription, BillingTransaction}

  def available?, do: StabileoBilling.provider() == Simulated

  def pay(%Account{id: account_id}, order_id, params) do
    with :ok <- available(),
         %BillingOrder{external_id: txn} = order when is_binary(txn) <-
           get(BillingOrder, order_id, account_id),
         {:ok, _txn} <- Simulated.complete_checkout(txn, params["card"], options(params)) do
      {:ok, Repo.get!(BillingOrder, order.id)}
    end
  end

  def renew(subscription_id, params),
    do: on_subscription(subscription_id, &Simulated.renew(&1, options(params)))

  def recover(subscription_id, params),
    do: on_subscription(subscription_id, &Simulated.recover(&1, options(params)))

  def pause(subscription_id, params),
    do: on_subscription(subscription_id, &Simulated.pause(&1, options(params)))

  def resume(subscription_id, params),
    do: on_subscription(subscription_id, &Simulated.resume(&1, options(params)))

  def refund(transaction_id, params) do
    with :ok <- available(),
         %BillingTransaction{} = txn <- get(BillingTransaction, transaction_id, nil) do
      type = if params["type"] == "partial", do: :partial, else: :full

      Simulated.create_refund(%{
        transaction_id: txn.external_id,
        type: type,
        amount: params["amount"],
        item_id: txn.item_id,
        reason: params["reason"] || "simulated refund"
      })
    end
  end

  def chargeback(transaction_id, params) do
    with :ok <- available(),
         %BillingTransaction{} = txn <- get(BillingTransaction, transaction_id, nil) do
      if params["reverse"] == true,
        do: Simulated.chargeback_reverse(txn.external_id, options(params)),
        else: Simulated.chargeback(txn.external_id, options(params))
    end
  end

  def flush do
    with :ok <- available(), do: Simulated.flush_delayed()
  end

  @doc "Takes test credits as a finished AI request would, through the same lots and order."
  def consume(%Account{id: account_id}, credits) when is_integer(credits) and credits > 0 do
    with :ok <- available(), do: Repo.transaction(fn -> spend(account_id, credits) end)
  end

  def consume(_account, _credits),
    do: {:error, {:validation, %{"credits" => ["must be a whole number above zero"]}}}

  defp spend(account_id, credits) do
    balance = Ledger.lock(account_id, "test")
    micros = credits * StabileoBilling.credit_micros()

    with {:ok, balance} <- Ledger.expire_due(balance),
         true <- balance.balance_micros > 0 || {:error, :ai_insufficient_balance},
         {:ok, _entry, balance} <-
           Ledger.post(balance, "usage", -micros, %{note: "simulated AI use"}) do
      balance.balance_micros
    else
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  defp on_subscription(id, fun) do
    with :ok <- available(),
         %BillingSubscription{} = sub <- get(BillingSubscription, id, nil) do
      fun.(sub.external_id)
    end
  end

  defp options(params), do: Map.take(params, ["delivery", "country", "outcome", "starts_at"])

  defp get(schema, id, account_id) do
    with {:ok, uuid} <- Ecto.UUID.cast(id),
         %{} = row <- Repo.get(schema, uuid),
         true <- is_nil(account_id) or row.account_id == account_id do
      row
    else
      _ -> {:error, :not_found}
    end
  end

  defp available, do: if(available?(), do: :ok, else: {:error, :billing_simulator_unavailable})
end
