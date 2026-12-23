defmodule StabileoAi.Holds do
  @moduledoc """
  Credits set aside for one operation before it runs. A hold takes nothing from the balance: it
  lowers what is available to anything else until its steps consume it, it is closed and what it
  did not use is released, or its time runs out. Every call is made inside a transaction holding
  the row from `StabileoAi.Ledger.lock/2`, which is what keeps two tabs or two retries from
  reserving the same credits twice.

  Each step is charged once per step key: a second call with the same key and the same request
  answers the first charge, the same key with another request is refused. A step starts only when
  its worst case fits both what the hold has left and what the account still has after other
  holds, so credits that expired, were refunded or ended with a cancellation while the operation
  ran are never spent. A step that starts pushes the hold's end out by the hold's time, up to
  `@max_life_s` from when it was made, so a long operation keeps its hold while it is working.

  Every transition is written to `ai_credit_hold_events`.
  """

  import Ecto.Query

  alias StabileoAi.Ledger
  alias StabileoRepo.{Clock, Repo}
  alias StabileoRepo.Schemas.{AiBalance, AiCreditHold, AiCreditHoldEvent, AiLedgerEntry}

  @ttl_s 30 * 60
  @max_life_s 6 * 3600
  @closings %{"completed" => "finalized", "failed" => "failed", "cancelled" => "cancelled"}

  def ttl_s, do: @ttl_s
  def max_life_s, do: @max_life_s

  @doc "What the account's open holds still keep aside, leaving out `except` when given."
  def held(%AiBalance{account_id: account_id, mode: mode}, except \\ nil) do
    now = Clock.utc_now()

    from(h in AiCreditHold,
      where:
        h.account_id == ^account_id and h.mode == ^mode and h.status == "open" and
          h.expires_at > ^now,
      select: coalesce(sum(h.reserved_micros - h.consumed_micros), 0)
    )
    |> then(&if(except, do: where(&1, [h], h.id != ^except), else: &1))
    |> Repo.one()
    |> to_integer()
  end

  @doc "What a new operation may count on: the balance less what is held, never below zero."
  def available(%AiBalance{} = balance), do: max(balance.balance_micros - held(balance), 0)

  @doc """
  Sets `attrs.micros` aside under `key`. The same key answers its hold, whatever became of it, when
  the request matches it (same quote, or same operation, tier, model, sheets and amount); any
  other request under that key is refused with what the key already holds.
  """
  def reserve(%AiBalance{} = balance, key, attrs) do
    expire(balance)

    case existing(balance, key) do
      %AiCreditHold{} = hold ->
        if same_request?(hold, attrs),
          do: {:ok, hold, :existing},
          else: {:error, {:idempotency_key_reused, described(hold)}}

      nil ->
        new_hold(balance, key, attrs)
    end
  end

  defp same_request?(hold, attrs) do
    (hold.quote_id != nil and hold.quote_id == attrs[:quote_id]) or
      {hold.operation, hold.tier, hold.model, hold.sheets, hold.reserved_micros} ==
        {attrs.operation, attrs[:tier], attrs[:model], attrs[:sheets], attrs.micros}
  end

  defp described(hold),
    do: %{
      hold_id: hold.id,
      operation: hold.operation,
      reserved_micros: hold.reserved_micros,
      status: hold.status
    }

  defp new_hold(balance, key, attrs) do
    if available(balance) < attrs.micros do
      {:error, :insufficient_credits}
    else
      %AiCreditHold{}
      |> AiCreditHold.changeset(%{
        account_id: balance.account_id,
        mode: balance.mode,
        operation: attrs.operation,
        idempotency_key: key,
        reserved_micros: attrs.micros,
        quote_id: attrs[:quote_id],
        tier: attrs[:tier],
        model: attrs[:model],
        sheets: attrs[:sheets],
        expires_at: DateTime.add(Clock.utc_now(), attrs[:ttl_s] || @ttl_s)
      })
      |> Ecto.Changeset.put_change(:inserted_at, Clock.utc_now())
      |> Repo.insert()
      |> case do
        {:ok, hold} ->
          event!(hold, "reserved", %{micros: hold.reserved_micros})
          {:ok, hold, :new}

        error ->
          error
      end
    end
  end

  defp existing(%AiBalance{account_id: account_id, mode: mode}, key),
    do: Repo.get_by(AiCreditHold, account_id: account_id, mode: mode, idempotency_key: key)

  @doc """
  Opens a step of a held operation whose cost will be at most `bound_micros`. Answers
  `{:ok, :new, hold}` to run it, `{:ok, {:replay, event}, hold}` when this step key was already
  charged for the same request, or the reason it may not run.
  """
  def begin_step(%AiBalance{} = balance, %AiCreditHold{} = hold, step_key, digest, bound_micros) do
    hold = locked(hold)

    case charged_step(hold, step_key) do
      %AiCreditHoldEvent{request_digest: ^digest} = event -> {:ok, {:replay, event}, hold}
      %AiCreditHoldEvent{} -> {:error, :step_key_reused}
      nil -> start_step(balance, hold, step_key, digest, bound_micros)
    end
  end

  defp start_step(balance, hold, step_key, digest, bound_micros) do
    now = Clock.utc_now()
    left = hold.reserved_micros - hold.consumed_micros

    cond do
      hold.status == "open" and DateTime.compare(hold.expires_at, now) != :gt ->
        expire_one(hold, now)
        {:error, :hold_closed}

      hold.status != "open" ->
        {:error, :hold_closed}

      bound_micros > left ->
        {:error, :over_reservation}

      bound_micros > balance.balance_micros - held(balance, hold.id) ->
        {:error, :insufficient_credits}

      true ->
        hold = extend(hold, now)

        event!(hold, "executing", %{
          step_key: step_key,
          request_digest: digest,
          detail: %{bound_micros: bound_micros}
        })

        {:ok, :new, hold}
    end
  end

  defp extend(hold, now) do
    longest = DateTime.add(hold.inserted_at, @max_life_s)
    wanted = Enum.min([DateTime.add(now, @ttl_s), longest], DateTime)
    expires_at = Enum.max([hold.expires_at, wanted], DateTime)

    hold
    |> Ecto.Changeset.change(expires_at: expires_at, steps: hold.steps + 1)
    |> Repo.update!()
  end

  @doc """
  Charges a step opened by `begin_step/5` what it cost. A step that cost nothing is recorded
  without a ledger entry.
  """
  def charge_step(
        %AiBalance{} = balance,
        %AiCreditHold{} = hold,
        step_key,
        digest,
        micros,
        detail
      )
      when micros >= 0 do
    hold = locked(hold)

    cond do
      charged_step(hold, step_key) != nil -> {:error, :step_key_reused}
      micros > hold.reserved_micros - hold.consumed_micros -> {:error, :over_reservation}
      true -> charge(balance, hold, step_key, digest, micros, detail)
    end
  end

  defp charge(balance, hold, step_key, digest, micros, detail) do
    entry =
      if micros > 0 do
        {:ok, entry, _balance} =
          Ledger.post(balance, "usage", -micros, %{
            source: "hold:" <> hold.id,
            external_id: step_key,
            note: hold.operation
          })

        entry.id
      end

    event!(hold, "consumed", %{
      step_key: step_key,
      request_digest: digest,
      micros: micros,
      detail: Map.put(detail, :ledger_entry_id, entry)
    })

    hold
    |> Ecto.Changeset.change(consumed_micros: hold.consumed_micros + micros)
    |> Repo.update()
  end

  @doc "Records a step that failed before costing anything: the hold stays open for a retry."
  def step_failed(%AiCreditHold{} = hold, step_key, digest, reason) do
    event!(hold, "step_failed", %{
      step_key: step_key,
      request_digest: digest,
      detail: %{reason: reason}
    })

    {:ok, hold}
  end

  @doc """
  Closes an open hold as `completed`, `failed` or `cancelled` and releases what it did not use.
  A completed hold that consumed something is `settled`; one that consumed nothing is `released`.
  Closing a hold that is already closed changes nothing and answers it as it is.
  """
  def close(%AiCreditHold{} = hold, outcome) when is_map_key(@closings, outcome) do
    hold = locked(hold)

    if hold.status == "open" do
      now = Clock.utc_now()
      left = hold.reserved_micros - hold.consumed_micros
      event!(hold, @closings[outcome], %{micros: hold.consumed_micros})
      if left > 0, do: event!(hold, "released", %{micros: left, detail: %{outcome: outcome}})

      hold
      |> Ecto.Changeset.change(status: status(outcome, hold), closed_at: now)
      |> Repo.update()
    else
      {:ok, hold}
    end
  end

  def closings, do: Map.keys(@closings)

  def release(%AiCreditHold{} = hold), do: close(hold, "completed")

  defp status("completed", %{consumed_micros: 0}), do: "released"
  defp status("completed", _hold), do: "settled"
  defp status(outcome, _hold), do: outcome

  @doc "Closes the account's holds whose time ran out, as expired, with what each had left."
  def expire(%AiBalance{account_id: account_id, mode: mode}) do
    now = Clock.utc_now()

    from(h in AiCreditHold,
      where:
        h.account_id == ^account_id and h.mode == ^mode and h.status == "open" and
          h.expires_at <= ^now,
      lock: "FOR UPDATE"
    )
    |> Repo.all()
    |> Enum.each(&expire_one(&1, now))

    :ok
  end

  defp expire_one(hold, now) do
    event!(hold, "expired", %{
      micros: hold.reserved_micros - hold.consumed_micros,
      inserted_at: Enum.min([hold.expires_at, now], DateTime)
    })

    hold
    |> Ecto.Changeset.change(status: "expired", closed_at: now)
    |> Repo.update!()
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

  def events(%AiCreditHold{id: id}),
    do:
      Repo.all(
        from(e in AiCreditHoldEvent,
          where: e.hold_id == ^id,
          order_by: [asc: e.seq]
        )
      )

  def account_events(account_id, mode, limit \\ 100),
    do:
      Repo.all(
        from(e in AiCreditHoldEvent,
          where: e.account_id == ^account_id and e.mode == ^mode,
          order_by: [desc: e.inserted_at, desc: e.seq],
          limit: ^limit
        )
      )

  @doc "The `consumed` event of a step key, or nil."
  def charged(%AiCreditHold{} = hold, step_key), do: charged_step(hold, step_key)

  defp charged_step(hold, step_key),
    do:
      Repo.one(
        from(e in AiCreditHoldEvent,
          where: e.hold_id == ^hold.id and e.kind == "consumed" and e.step_key == ^step_key
        )
      )

  @doc "The usage entries a hold's steps posted, for checking the hold against the ledger."
  def usage_entries(%AiCreditHold{id: id}) do
    source = "hold:" <> id
    Repo.all(from(e in AiLedgerEntry, where: e.source == ^source and e.kind == "usage"))
  end

  defp locked(hold),
    do: Repo.one!(from(h in AiCreditHold, where: h.id == ^hold.id, lock: "FOR UPDATE"))

  defp event!(hold, kind, attrs) do
    %AiCreditHoldEvent{}
    |> AiCreditHoldEvent.changeset(
      Map.merge(%{inserted_at: Clock.utc_now()}, attrs)
      |> Map.merge(%{hold_id: hold.id, account_id: hold.account_id, mode: hold.mode, kind: kind})
    )
    |> Repo.insert!()
  end

  defp to_integer(%Decimal{} = d), do: Decimal.to_integer(d)
  defp to_integer(n) when is_integer(n), do: n
  defp to_integer(nil), do: 0
end
