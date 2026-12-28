defmodule StabileoBilling.Spend do
  @moduledoc """
  Control over what AI work costs, for the person paying: a quote before an operation,
  confirmation above a threshold, limits per operation and per month, warnings before credits run
  short, credits set aside for an operation (`StabileoAi.Holds`) and a history that says what each
  movement was. Changes are allowed in the sandbox only (`test` mode): the real AI service does
  not read holds or these limits, so nothing here affects a real balance.

  The server is the only authority on amounts. An estimate is stored as a quote
  (`ai_spend_quotes`) priced in whole credits, rounded up; a reservation names a quote and the
  confirmation names the same quote, so a confirmation given for one price never covers another.
  A quote whose price changed by the time it is reserved is refused as stale and must be asked
  again. What a step of the operation costs is measured by the server that runs it
  (`StabileoBilling.SandboxAi`), never sent by the browser.

  Estimates and reservations judge an amount the same way (`assess/2`), under the account's lock:
  per-operation cap, then the month (what was spent this calendar month plus what open holds keep
  aside) against the monthly cap, then what is available. An amount exactly at a cap fits.
  Limits changed while holds are open apply to new reservations only: an open hold keeps the
  authorization it was given.
  """

  import Ecto.Query

  alias StabileoAi.{CreditPolicy, Holds, Ledger}
  alias StabileoBilling.Estimates
  alias StabileoRepo.{AccountLock, Clock, Repo}
  alias StabileoRepo.Schemas.{Account, AiCreditHold, AiLedgerEntry, AiSpendLimit, AiSpendQuote}

  @credit 10_000
  @quote_ttl_s 15 * 60

  def limits(%Account{id: id}, mode) do
    own = Repo.get_by(AiSpendLimit, account_id: id, mode: mode) || %AiSpendLimit{}
    policy = CreditPolicy.current(mode)

    %{
      confirm_above_micros: own.confirm_above_micros || policy["confirm_above_credits"] * @credit,
      per_operation_cap_micros:
        own.per_operation_cap_micros || micros(policy["per_operation_cap_credits"]),
      monthly_cap_micros: own.monthly_cap_micros || micros(policy["monthly_cap_credits"]),
      own: own.id != nil
    }
  end

  def set_limits(%Account{id: id}, params) do
    with {:ok, mode} <- writable() do
      attrs = %{
        account_id: id,
        mode: mode,
        confirm_above_micros: credits_param(params["confirm_above_credits"]),
        per_operation_cap_micros: credits_param(params["per_operation_cap_credits"]),
        monthly_cap_micros: credits_param(params["monthly_cap_credits"])
      }

      Repo.transaction(fn -> put_limits(attrs) end)
    end
  end

  defp put_limits(%{account_id: id, mode: mode} = attrs) do
    AccountLock.share!(id)

    (Repo.get_by(AiSpendLimit, account_id: id, mode: mode) || %AiSpendLimit{})
    |> AiSpendLimit.changeset(attrs)
    |> Repo.insert_or_update()
    |> case do
      {:ok, limit} -> limit
      {:error, changeset} -> Repo.rollback(changeset)
    end
  end

  @doc """
  Where the account stands: balance, held, available, spent this month, its limits and warnings.
  `{:error, :account_unavailable}` for an account restricted or erased meanwhile.
  """
  def summary(%Account{} = account) do
    mode = StabileoBilling.mode()

    Repo.transaction(fn ->
      balance = current(account, mode)
      pos = position(account, balance)

      %{
        mode: mode,
        balance_micros: pos.balance_micros,
        held_micros: pos.held_micros,
        available_micros: pos.available_micros,
        spent_month_micros: pos.spent_month_micros,
        committed_month_micros: pos.committed_month_micros,
        limits: pos.limits,
        warnings: warnings(account, mode, pos)
      }
    end)
  end

  @doc """
  Prices `params` (`operation`, `tier`, `sheets`) for the account and stores the price as a quote
  it can reserve within #{div(@quote_ttl_s, 60)} minutes, with whether it needs confirmation and
  whether it fits what the account has and allows. Outside the sandbox it answers the estimate
  without storing a quote.
  """
  def estimate(%Account{} = account, params) do
    mode = StabileoBilling.mode()

    with {:ok, e} <- Estimates.estimate(params),
         do: Repo.transaction(fn -> priced(account, mode, e) end)
  end

  defp priced(account, mode, e) do
    amount = rounded(e.p95_micros)
    pos = position(account, current(account, mode))
    verdict = assess(amount, pos)
    quote = if mode == "test", do: store_quote!(account, mode, e, amount, pos)

    Map.merge(e, %{
      quote_id: quote && quote.id,
      quote_expires_at: quote && quote.expires_at,
      model: Estimates.model(e.tier),
      covers: Estimates.requests(e.operation),
      micros: amount,
      needs_confirmation: amount > pos.limits.confirm_above_micros,
      fits: verdict == :ok,
      blocked_by: blocked_by(verdict),
      available_micros: pos.available_micros
    })
  end

  defp store_quote!(account, mode, e, amount, pos) do
    %AiSpendQuote{}
    |> AiSpendQuote.changeset(%{
      account_id: account.id,
      mode: mode,
      operation: e.operation,
      tier: e.tier,
      model: Estimates.model(e.tier),
      sheets: e.sheets,
      micros: amount,
      needs_confirmation: amount > pos.limits.confirm_above_micros,
      source: e.source,
      expires_at: DateTime.add(Clock.utc_now(), @quote_ttl_s)
    })
    |> Ecto.Changeset.put_change(:inserted_at, Clock.utc_now())
    |> Repo.insert!()
  end

  @doc """
  Sets credits aside for the operation a quote priced. `idempotency_key` makes a double click or a
  retry answer the same hold; the same key with another quote is refused. Above the confirmation
  threshold `confirm` must name the quote. Over a limit or over what is available it is refused,
  with cheaper alternatives when there are some.
  """
  def reserve(%Account{} = account, params) do
    with {:ok, mode} <- writable(),
         {:ok, key} <- key(params["idempotency_key"]),
         {:ok, quote_id} <- uuid(params["quote_id"], "quote_id"),
         :ok <- settle(account, mode) do
      Repo.transaction(fn -> reserve_locked(account, mode, key, quote_id, params) end)
      |> unwrap()
    end
  end

  defp reserve_locked(account, mode, key, quote_id, params) do
    balance = current(account, mode)

    case Repo.get_by(AiCreditHold, account_id: account.id, mode: mode, idempotency_key: key) do
      %AiCreditHold{quote_id: ^quote_id} = hold ->
        hold

      %AiCreditHold{} = hold ->
        Repo.rollback(
          {:idempotency_key_reused,
           %{hold_id: hold.id, operation: hold.operation, status: hold.status}}
        )

      nil ->
        quote = fetch_quote(account, mode, quote_id)
        new_reservation(account, balance, key, quote, params)
    end
  end

  defp fetch_quote(account, mode, quote_id) do
    now = Clock.utc_now()

    case Repo.get(AiSpendQuote, quote_id) do
      %AiSpendQuote{account_id: id, mode: ^mode} = quote when id == account.id ->
        cond do
          DateTime.compare(quote.expires_at, now) != :gt ->
            Repo.rollback(:quote_expired)

          Repo.exists?(from(h in AiCreditHold, where: h.quote_id == ^quote.id)) ->
            Repo.rollback(:quote_used)

          true ->
            quote
        end

      _ ->
        Repo.rollback(:quote_not_found)
    end
  end

  defp new_reservation(account, balance, key, quote, params) do
    current = current_price(quote)
    pos = position(account, balance)

    cond do
      current != quote.micros ->
        Repo.rollback({:quote_stale, %{quoted_micros: quote.micros, current_micros: current}})

      quote.micros > pos.limits.confirm_above_micros and params["confirm"] != quote.id ->
        Repo.rollback(
          {:confirmation_required,
           %{
             quote_id: quote.id,
             credits_micros: quote.micros,
             confirm_above_micros: pos.limits.confirm_above_micros
           }}
        )

      (verdict = assess(quote.micros, pos)) != :ok ->
        Repo.rollback(
          {:spend_refused,
           %{reason: blocked_by(verdict), alternatives: alternatives(quote.operation)}}
        )

      true ->
        attrs =
          Map.take(quote, [:operation, :tier, :model, :sheets])
          |> Map.merge(%{micros: quote.micros, quote_id: quote.id})

        case Holds.reserve(balance, key, attrs) do
          {:ok, hold, _} -> hold
          {:error, reason} -> Repo.rollback(reason)
        end
    end
  end

  defp current_price(quote) do
    {:ok, e} =
      Estimates.estimate(%{
        "operation" => quote.operation,
        "tier" => quote.tier,
        "sheets" => quote.sheets
      })

    rounded(e.p95_micros)
  end

  @doc """
  Closes a hold as `completed` (the default), `failed` or `cancelled`, releasing what it did not
  use. Closing again changes nothing.
  """
  def close(%Account{} = account, hold_id, outcome \\ "completed") do
    with {:ok, mode} <- writable(),
         {:ok, outcome} <- outcome(outcome) do
      on_hold(account, mode, hold_id, fn _balance, hold -> Holds.close(hold, outcome) end)
    end
  end

  def release(%Account{} = account, hold_id), do: close(account, hold_id, "completed")

  @doc "The account's own hold reserved with `idempotency_key`, with its events, or `:not_found`."
  def hold_by_key(%Account{id: id} = account, key) do
    mode = StabileoBilling.mode()

    with {:ok, key} <- key(key) do
      case Repo.get_by(AiCreditHold, account_id: id, mode: mode, idempotency_key: key) do
        %AiCreditHold{} = hold -> hold(account, hold.id)
        nil -> {:error, :not_found}
      end
    end
  end

  @doc "The account's own hold, with its events, or `:not_found`. Holds past their time are expired first."
  def hold(%Account{} = account, hold_id) do
    mode = StabileoBilling.mode()

    with :ok <- if(mode == "test", do: settle(account, mode), else: :ok),
         {:ok, hold} <- own_hold(account, mode, hold_id),
         do: {:ok, %{hold: hold, events: Holds.events(hold)}}
  end

  @doc false
  def on_hold(account, mode, hold_id, fun) do
    with :ok <- settle(account, mode) do
      Repo.transaction(fn -> run_on_hold(account, mode, hold_id, fun) end) |> unwrap()
    end
  end

  defp run_on_hold(account, mode, hold_id, fun) do
    balance = current(account, mode)

    case own_hold(account, mode, hold_id) do
      {:ok, hold} -> hold_result(fun.(balance, hold))
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  defp hold_result({:ok, value}), do: value
  defp hold_result({:error, reason}), do: Repo.rollback(reason)

  @kinds %{
    "subscription_grant" => "granted",
    "purchase" => "granted",
    "signup_grant" => "granted",
    "admin_grant" => "granted",
    "promo_grant" => "granted",
    "compensation" => "granted",
    "usage" => "consumed",
    "expiry" => "expired",
    "refund" => "taken_back",
    "chargeback" => "taken_back",
    "chargeback_reversal" => "restored"
  }

  @hold_kinds %{"reserved" => "reserved", "released" => "released", "expired" => "released"}

  @doc """
  The account's movements in plain categories, newest first: granted, reserved, consumed,
  released, expired, taken back (refund or chargeback) and restored. A hold shows when it was
  reserved and, for what it did not use, when that was released (finished, failed, cancelled or
  run out, in `outcome`). Credits that expired are the `expiry` entries of the ledger.
  """
  def history(%Account{id: id}, limit \\ 100) do
    mode = StabileoBilling.mode()

    entries =
      Repo.all(
        from(e in AiLedgerEntry,
          where: e.account_id == ^id and e.mode == ^mode,
          order_by: [desc: e.inserted_at],
          limit: ^limit
        )
      )
      |> Enum.map(
        &%{
          category: Map.get(@kinds, &1.kind, "other"),
          micros: &1.amount_micros,
          at: &1.inserted_at,
          operation: operation_of(&1),
          hold_id: hold_of(&1),
          outcome: nil,
          id: &1.id
        }
      )

    holds = Map.new(Holds.list(id, mode, limit), &{&1.id, &1})

    events =
      id
      |> Holds.account_events(mode, limit)
      |> Enum.filter(&Map.has_key?(@hold_kinds, &1.kind))
      |> Enum.map(fn e ->
        %{
          category: @hold_kinds[e.kind],
          micros: e.micros,
          at: e.inserted_at,
          operation: holds[e.hold_id] && holds[e.hold_id].operation,
          hold_id: e.hold_id,
          outcome: outcome_of(e),
          id: e.id
        }
      end)

    (entries ++ events)
    |> Enum.sort_by(& &1.at, {:desc, DateTime})
    |> Enum.take(limit)
  end

  defp outcome_of(%{kind: "expired"}), do: "expired"
  defp outcome_of(%{kind: "released", detail: detail}), do: detail["outcome"] || detail[:outcome]
  defp outcome_of(_event), do: nil

  defp operation_of(%AiLedgerEntry{source: "hold:" <> _, note: note}), do: note
  defp operation_of(_entry), do: nil

  defp hold_of(%AiLedgerEntry{source: "hold:" <> hold_id}), do: hold_id
  defp hold_of(_entry), do: nil

  # Credits run out on time even under an open hold, and waiting grants start on time: both are
  # applied before anything is judged, so what is available is what can really be spent.
  defp current(account, mode) do
    AccountLock.share!(account.id)
    {:ok, balance} = account.id |> Ledger.lock(mode) |> Ledger.expire_due()
    Holds.expire(balance)
    balance
  end

  # Commits what time already decided before a call that may roll back, so a refused step or
  # reservation does not undo an expiry.
  defp settle(account, mode) do
    with {:ok, _} <- Repo.transaction(fn -> current(account, mode) end), do: :ok
  end

  @doc false
  def position(%Account{} = account, balance) do
    held = Holds.held(balance)
    spent = spent_this_month(account.id, balance.mode)

    %{
      balance_micros: balance.balance_micros,
      held_micros: held,
      available_micros: max(balance.balance_micros - held, 0),
      spent_month_micros: spent,
      committed_month_micros: spent + held,
      limits: limits(account, balance.mode)
    }
  end

  @doc false
  def assess(micros, pos) do
    caps = pos.limits

    cond do
      caps.per_operation_cap_micros && micros > caps.per_operation_cap_micros ->
        {:over, :per_operation_cap}

      caps.monthly_cap_micros && pos.committed_month_micros + micros > caps.monthly_cap_micros ->
        {:over, :monthly_cap}

      micros > pos.available_micros ->
        {:over, :available}

      true ->
        :ok
    end
  end

  defp warnings(account, mode, pos) do
    typical =
      for op <- ["chat", "build_model", "read_plan", "engineering_review"],
          {:ok, e} = Estimates.estimate(%{"operation" => op}),
          rounded(e.p95_micros) > pos.available_micros,
          do: op

    cap =
      case pos.limits.monthly_cap_micros do
        nil -> []
        c when pos.committed_month_micros >= c -> ["monthly_cap_reached"]
        c when pos.committed_month_micros * 10 >= c * 8 -> ["monthly_cap_near"]
        _ -> []
      end

    soon = DateTime.add(Clock.utc_now(), 7 * 86_400)

    expiring =
      Ledger.credits(account.id, mode).expiring
      |> Enum.filter(&(DateTime.compare(&1.expires_at, soon) != :gt))
      |> Enum.map(& &1.remaining_micros)
      |> Enum.sum()

    [%{kind: "not_enough_for", operations: typical} | Enum.map(cap, &%{kind: &1})]
    |> Enum.reject(&(&1[:operations] == []))
    |> Kernel.++(if expiring > 0, do: [%{kind: "expiring_soon", micros: expiring}], else: [])
  end

  defp blocked_by(:ok), do: nil
  defp blocked_by({:over, what}), do: Atom.to_string(what)

  defp alternatives(op) do
    case Estimates.estimate(%{"operation" => op}) do
      {:ok, e} -> e.alternatives
      _ -> []
    end
  end

  defp spent_this_month(account_id, mode) do
    now = Clock.utc_now()
    start = %{now | day: 1, hour: 0, minute: 0, second: 0, microsecond: {0, 6}}

    Repo.one(
      from(e in AiLedgerEntry,
        where:
          e.account_id == ^account_id and e.mode == ^mode and e.kind == "usage" and
            e.inserted_at >= ^start,
        select: coalesce(sum(e.amount_micros), 0)
      )
    )
    |> then(&(-to_integer(&1)))
  end

  @doc false
  def own_hold(%Account{id: id}, mode, hold_id) do
    with {:ok, uuid} <- Ecto.UUID.cast(hold_id),
         %AiCreditHold{account_id: ^id, mode: ^mode} = hold <- Repo.get(AiCreditHold, uuid) do
      {:ok, hold}
    else
      _ -> {:error, :not_found}
    end
  end

  @doc false
  def writable do
    if StabileoBilling.mode() == "test",
      do: {:ok, "test"},
      else: {:error, :spend_controls_sandbox_only}
  end

  @doc "Whole credits, rounded up: what a quote and a hold are priced in."
  def rounded(micros), do: div(micros + @credit - 1, @credit) * @credit

  defp key(k) when is_binary(k) and byte_size(k) in 8..100, do: {:ok, k}

  defp key(_),
    do: {:error, {:validation, %{"idempotency_key" => ["must be 8 to 100 characters"]}}}

  defp uuid(value, field) do
    case Ecto.UUID.cast(value) do
      {:ok, id} -> {:ok, id}
      :error -> {:error, {:validation, %{field => ["must be the id the estimate answered"]}}}
    end
  end

  defp outcome(o) when is_binary(o) do
    if o in Holds.closings(),
      do: {:ok, o},
      else: {:error, {:validation, %{"outcome" => ["must be completed, failed or cancelled"]}}}
  end

  defp outcome(nil), do: {:ok, "completed"}
  defp outcome(_), do: outcome("")

  defp credits_param(nil), do: nil
  defp credits_param(n) when is_integer(n), do: n * @credit
  defp credits_param(_), do: -1

  defp micros(nil), do: nil
  defp micros(n), do: n * @credit

  defp unwrap({:ok, value}), do: {:ok, value}
  defp unwrap({:error, reason}), do: {:error, reason}

  defp to_integer(%Decimal{} = d), do: Decimal.to_integer(d)
  defp to_integer(n) when is_integer(n), do: n
  defp to_integer(nil), do: 0
end
