defmodule StabileoBilling.Erasure do
  @moduledoc """
  What billing does when an account is erased. `stop/1` and `erase/1` run inside the erasure's
  transaction, with the account row locked, and call no provider: they leave a job per
  subscription and per unpaid checkout (`StabileoBilling.Workers.CloseErased`), committed with the
  erasure, that carries the provider's ids and not ours, because our rows go first.

  Payments and refunds stay as accounting records with no link to the person. What the provider
  says later about an erased account grants nothing and is stored without its content.
  """

  import Ecto.Query

  alias StabileoBilling.Workers.CloseErased
  alias StabileoRepo.Repo

  alias StabileoRepo.Schemas.{
    Account,
    AiCreditAllocation,
    AiCreditHold,
    AiCreditHoldEvent,
    AiCreditLot,
    AiScheduledGrant,
    AiSpendLimit,
    AiSpendQuote,
    BillingAdjustment,
    BillingCustomer,
    BillingEvent,
    BillingIssue,
    BillingOrder,
    BillingSubscription,
    BillingTransaction,
    ErasedAccount
  }

  @owned [
    AiCreditAllocation,
    AiCreditHoldEvent,
    AiCreditHold,
    AiSpendQuote,
    AiSpendLimit,
    AiScheduledGrant,
    AiCreditLot,
    BillingOrder,
    BillingSubscription,
    BillingCustomer
  ]
  @unlinked [BillingTransaction, BillingAdjustment, BillingIssue]
  @redacted %{"redacted" => "privacy"}

  def redacted_payload, do: @redacted

  @doc "What an erasure would touch: live subscriptions, recorded payments, and the provider's customer ids."
  def impact(account_id) do
    %{
      subscriptions: Repo.aggregate(live(account_id), :count),
      payments:
        Repo.aggregate(
          from(t in BillingTransaction,
            where: t.account_id == ^account_id and t.status == "completed"
          ),
          :count
        ),
      customers:
        Repo.all(
          from(c in BillingCustomer,
            where: c.account_id == ^account_id,
            order_by: c.inserted_at,
            select: c.external_id
          )
        )
    }
  end

  @doc "Leaves the jobs that end every charge. Repeating it leaves no second job while one waits."
  def stop(account_id) do
    hash = ErasedAccount.hash(account_id)

    for sub <- Repo.all(live(account_id)),
        do: CloseErased.enqueue("subscription", sub.provider, sub.mode, sub.external_id, hash)

    for order <- Repo.all(unpaid(account_id)),
        do: CloseErased.enqueue("checkout", order.provider, order.mode, order.external_id, hash)

    :ok
  end

  @doc "`stop/1`, then deletes what belongs to the account and unlinks the accounting records."
  def erase(account_id) do
    :ok = stop(account_id)
    redact_events(account_id)

    for schema <- @unlinked,
        do:
          Repo.update_all(from(r in schema, where: r.account_id == ^account_id),
            set: [account_id: nil]
          )

    for schema <- @owned,
        do: Repo.delete_all(from(r in schema, where: r.account_id == ^account_id))

    :ok
  end

  @doc "Whether the account a provider's object names was erased, or is being erased."
  def erased?(%{"account_id" => id}) when is_binary(id) do
    case Ecto.UUID.cast(id) do
      {:ok, id} ->
        Repo.exists?(from(a in Account, where: a.id == ^id and not is_nil(a.restricted_at))) or
          Repo.exists?(from(e in ErasedAccount, where: e.account_hash == ^ErasedAccount.hash(id)))

      :error ->
        false
    end
  end

  def erased?(_custom_data), do: false

  @doc "The hash of the account a provider's object names, or nil."
  def account_hash(%{"account_id" => id}) when is_binary(id) do
    case Ecto.UUID.cast(id) do
      {:ok, id} -> ErasedAccount.hash(id)
      :error -> nil
    end
  end

  def account_hash(_custom_data), do: nil

  defp live(account_id),
    do:
      from(s in BillingSubscription,
        where: s.account_id == ^account_id and s.status in ^BillingSubscription.live_statuses(),
        order_by: s.inserted_at
      )

  defp unpaid(account_id),
    do:
      from(o in BillingOrder,
        where:
          o.account_id == ^account_id and o.status in ["open", "expired"] and
            not is_nil(o.external_id),
        order_by: o.inserted_at
      )

  # Events not applied yet keep their content: applying them is what redacts them.
  defp redact_events(account_id) do
    customers = impact(account_id).customers

    Repo.update_all(
      from(e in BillingEvent,
        where:
          e.status in ["processed", "ignored"] and
            (fragment("?->>'customer_id'", e.payload) in ^customers or
               fragment("?->>'id'", e.payload) in ^customers or
               fragment("?->'custom_data'->>'account_id'", e.payload) == ^account_id)
      ),
      set: [payload: @redacted]
    )
  end
end
