defmodule StabileoAi.Holds do
  @moduledoc """
  Credits set aside for one operation before it runs. A hold takes nothing from the balance: it
  lowers what is available to anything else until the operation consumes it, releases what it did
  not use, or its time runs out. Consuming posts ordinary `usage` entries, one per step key, so a
  retried step is charged once. Every call is made inside a transaction with the row from
  `StabileoAi.Ledger.lock/2`, and reserving the same key twice answers the same hold.
  """

  import Ecto.Query

  alias StabileoAi.Ledger
  alias StabileoRepo.{Clock, Repo}
  alias StabileoRepo.Schemas.{AiBalance, AiCreditHold, AiLedgerEntry}

  @ttl_s 30 * 60

  @doc "What is held and not yet consumed by the account's live holds."
  def held(%AiBalance{account_id: account_id, mode: mode}) do
    now = Clock.utc_now()

    Repo.one(
      from(h in AiCreditHold,
        where:
          h.account_id == ^account_id and h.mode == ^mode and h.status == "open" and
            h.expires_at > ^now,
        select: coalesce(sum(h.reserved_micros - h.consumed_micros), 0)
      )
    )
    |> to_integer()
  end

  @doc "The balance less what is held: what a new operation may count on."
  def available(%AiBalance{} = balance), do: balance.balance_micros - held(balance)

  def reserve(%AiBalance{} = balance, key, operation, micros, ttl_s \\ @ttl_s) when micros > 0 do
    expire(balance)

    case existing(balance, key) do
      %AiCreditHold{} = hold -> {:ok, hold, :existing}
      nil -> new_hold(balance, key, operation, micros, ttl_s)
    end
  end

  defp new_hold(balance, key, operation, micros, ttl_s) do
    if available(balance) < micros do
      {:error, :insufficient_credits}
    else
      %AiCreditHold{}
      |> AiCreditHold.changeset(%{
        account_id: balance.account_id,
        mode: balance.mode,
        operation: operation,
        idempotency_key: key,
        reserved_micros: micros,
        expires_at: DateTime.add(Clock.utc_now(), ttl_s)
      })
      |> Repo.insert()
      |> case do
        {:ok, hold} -> {:ok, hold, :new}
        error -> error
      end
    end
  end

  defp existing(%AiBalance{account_id: account_id, mode: mode}, key),
    do: Repo.get_by(AiCreditHold, account_id: account_id, mode: mode, idempotency_key: key)

  @doc """
  Charges `micros` of an open hold for one step. The same step key charges once; going past what
  was reserved, or using a hold that is closed or ran out, is refused.
  """
  def consume(%AiBalance{} = balance, %AiCreditHold{} = hold, micros, step_key) when micros > 0 do
    hold = Repo.one!(from(h in AiCreditHold, where: h.id == ^hold.id, lock: "FOR UPDATE"))
    source = "hold:" <> hold.id

    cond do
      Repo.exists?(
        from(e in AiLedgerEntry,
          where: e.source == ^source and e.external_id == ^step_key and e.kind == "usage"
        )
      ) ->
        {:ok, hold}

      hold.status != "open" or DateTime.compare(hold.expires_at, Clock.utc_now()) != :gt ->
        {:error, :hold_closed}

      micros > hold.reserved_micros - hold.consumed_micros ->
        {:error, :over_reservation}

      true ->
        charge(balance, hold, micros, source, step_key)
    end
  end

  defp charge(balance, hold, micros, source, step_key) do
    attrs = %{source: source, external_id: step_key, note: hold.operation}

    with {:ok, _entry, _balance} <- Ledger.post(balance, "usage", -micros, attrs) do
      consumed = hold.consumed_micros + micros
      status = if consumed == hold.reserved_micros, do: "settled", else: "open"

      hold
      |> Ecto.Changeset.change(
        consumed_micros: consumed,
        status: status,
        closed_at: closed_at(status)
      )
      |> Repo.update()
    end
  end

  @doc "Frees what an open hold did not use. Releasing again changes nothing."
  def release(%AiCreditHold{} = hold) do
    hold = Repo.one!(from(h in AiCreditHold, where: h.id == ^hold.id, lock: "FOR UPDATE"))

    if hold.status == "open",
      do:
        hold
        |> Ecto.Changeset.change(status: "released", closed_at: Clock.utc_now())
        |> Repo.update(),
      else: {:ok, hold}
  end

  @doc "Closes the account's holds whose time ran out, as expired."
  def expire(%AiBalance{account_id: account_id, mode: mode}) do
    now = Clock.utc_now()

    Repo.update_all(
      from(h in AiCreditHold,
        where:
          h.account_id == ^account_id and h.mode == ^mode and h.status == "open" and
            h.expires_at <= ^now
      ),
      set: [status: "expired", closed_at: now, updated_at: DateTime.utc_now()]
    )

    :ok
  end

  def list(account_id, mode, limit \\ 50) do
    Repo.all(
      from(h in AiCreditHold,
        where: h.account_id == ^account_id and h.mode == ^mode,
        order_by: [desc: h.inserted_at],
        limit: ^limit
      )
    )
  end

  defp closed_at("open"), do: nil
  defp closed_at(_status), do: Clock.utc_now()

  defp to_integer(%Decimal{} = d), do: Decimal.to_integer(d)
  defp to_integer(n) when is_integer(n), do: n
  defp to_integer(nil), do: 0
end
