defmodule StabileoBilling.Spend do
  @moduledoc """
  Control over what AI work costs, for the person paying: estimates before an operation,
  confirmation above a threshold, limits per operation and per month, warnings before credits run
  short, credits set aside for an operation (`StabileoAi.Holds`) and a history that says what each
  movement was. Changes are allowed in the sandbox only (`test` mode): the real AI service does
  not read holds or these limits yet, so nothing here affects a real balance.

  Limits are the policy's defaults (`confirm_above_credits`, `per_operation_cap_credits`,
  `monthly_cap_credits`) unless the account set its own; an account can make them stricter or
  looser within what the policy allows to be set.
  """

  import Ecto.Query

  alias StabileoAi.{CreditPolicy, Holds, Ledger}
  alias StabileoBilling.Estimates
  alias StabileoRepo.{Clock, Repo}
  alias StabileoRepo.Schemas.{Account, AiCreditHold, AiLedgerEntry, AiSpendLimit}

  @credit 10_000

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

      (Repo.get_by(AiSpendLimit, account_id: id, mode: mode) || %AiSpendLimit{})
      |> AiSpendLimit.changeset(attrs)
      |> Repo.insert_or_update()
    end
  end

  @doc "Where the account stands: balance, held, available, spent this month, its limits and warnings."
  def summary(%Account{} = account) do
    mode = StabileoBilling.mode()

    {:ok, summary} =
      Repo.transaction(fn ->
        balance = Ledger.lock(account.id, mode)
        Holds.expire(balance)
        held = Holds.held(balance)
        spent = spent_this_month(account.id, mode)
        limits = limits(account, mode)
        available = balance.balance_micros - held

        %{
          mode: mode,
          balance_micros: balance.balance_micros,
          held_micros: held,
          available_micros: available,
          spent_month_micros: spent,
          limits: limits,
          warnings: warnings(account, mode, available, spent, limits)
        }
      end)

    summary
  end

  @doc "An estimate for `params`, with whether it fits what the account has and allows."
  def estimate(%Account{} = account, params) do
    with {:ok, estimate} <- Estimates.estimate(params) do
      s = summary(account)

      {:ok,
       Map.merge(estimate, %{
         needs_confirmation: estimate.p95_micros > s.limits.confirm_above_micros,
         fits: fits(estimate.p95_micros, s) == :ok,
         blocked_by: blocked_by(fits(estimate.p95_micros, s)),
         available_micros: s.available_micros
       })}
    end
  end

  @doc """
  Sets credits aside for one operation. `idempotency_key` makes a double click or a retry answer
  the same hold. Above the confirmation threshold it needs `confirmed: true`; over a limit or over
  what is available it is refused, with cheaper alternatives when there are some.
  """
  def reserve(%Account{} = account, params) do
    with {:ok, mode} <- writable(),
         {:ok, key} <- key(params["idempotency_key"]),
         {:ok, op} <- operation(params["operation"]),
         {:ok, micros} <- amount(params["credits"]) do
      Repo.transaction(fn -> reserve_locked(account, mode, key, op, micros, params) end)
      |> unwrap()
    end
  end

  defp reserve_locked(account, mode, key, op, micros, params) do
    balance = Ledger.lock(account.id, mode)
    Holds.expire(balance)

    case Repo.get_by(AiCreditHold, account_id: account.id, mode: mode, idempotency_key: key) do
      %AiCreditHold{} = hold -> hold
      nil -> new_reservation(account, balance, mode, key, op, micros, params)
    end
  end

  defp new_reservation(account, balance, mode, key, op, micros, params) do
    limits = limits(account, mode)

    s = %{
      available_micros: Holds.available(balance),
      spent_month_micros: spent_this_month(account.id, mode) + Holds.held(balance),
      limits: limits
    }

    cond do
      micros > limits.confirm_above_micros and params["confirmed"] != true ->
        Repo.rollback(
          {:confirmation_required,
           %{credits_micros: micros, confirm_above_micros: limits.confirm_above_micros}}
        )

      (verdict = fits(micros, s)) != :ok ->
        Repo.rollback(
          {:spend_refused, %{reason: blocked_by(verdict), alternatives: alternatives(op)}}
        )

      true ->
        case Holds.reserve(balance, key, op, micros) do
          {:ok, hold, _} -> hold
          {:error, reason} -> Repo.rollback(reason)
        end
    end
  end

  @doc "Sandbox only: charges a step of a held operation, standing in for the AI service."
  def consume(%Account{} = account, hold_id, params) do
    with {:ok, mode} <- writable(),
         {:ok, micros} <- amount(params["credits"]),
         {:ok, step} <- key(params["step_key"]) do
      on_hold(account, mode, hold_id, &Holds.consume(&1, &2, micros, step))
    end
  end

  def release(%Account{} = account, hold_id) do
    with {:ok, mode} <- writable(),
         do: on_hold(account, mode, hold_id, fn _balance, hold -> Holds.release(hold) end)
  end

  defp on_hold(account, mode, hold_id, fun) do
    Repo.transaction(fn ->
      balance = Ledger.lock(account.id, mode)

      case own_hold(account, mode, hold_id) do
        {:ok, hold} -> hold_result(fun.(balance, hold))
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
    |> unwrap()
  end

  defp hold_result({:ok, hold}), do: hold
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

  @doc """
  The account's movements in plain categories, newest first: granted, reserved, consumed,
  released, expired, taken back (refund or chargeback) and restored. Holds appear as reserved,
  then as released or expired for what they did not use.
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
          id: &1.id
        }
      )

    holds =
      id
      |> Holds.list(mode, limit)
      |> Enum.flat_map(fn h ->
        reserved = [
          %{
            category: "reserved",
            micros: h.reserved_micros,
            at: h.inserted_at,
            operation: h.operation,
            id: h.id
          }
        ]

        left = h.reserved_micros - h.consumed_micros

        closed =
          if h.status in ["released", "expired"] and left > 0,
            do: [
              %{
                category: h.status,
                micros: left,
                at: h.closed_at,
                operation: h.operation,
                id: h.id <> ":" <> h.status
              }
            ],
            else: []

        reserved ++ closed
      end)

    (entries ++ holds)
    |> Enum.sort_by(& &1.at, {:desc, DateTime})
    |> Enum.take(limit)
  end

  defp operation_of(%AiLedgerEntry{source: "hold:" <> _, note: note}), do: note
  defp operation_of(_entry), do: nil

  defp warnings(account, mode, available, spent, limits) do
    typical =
      for op <- ["chat", "build_model", "read_plan", "engineering_review"],
          {:ok, e} = Estimates.estimate(%{"operation" => op}),
          e.p95_micros > available,
          do: op

    cap =
      case limits.monthly_cap_micros do
        nil -> []
        c when spent >= c -> ["monthly_cap_reached"]
        c when spent * 10 >= c * 8 -> ["monthly_cap_near"]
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

  defp fits(micros, s) do
    cond do
      s.limits.per_operation_cap_micros && micros > s.limits.per_operation_cap_micros ->
        {:over, :per_operation_cap}

      s.limits.monthly_cap_micros && s.spent_month_micros + micros > s.limits.monthly_cap_micros ->
        {:over, :monthly_cap}

      micros > s.available_micros ->
        {:over, :available}

      true ->
        :ok
    end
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

  defp own_hold(%Account{id: id}, mode, hold_id) do
    with {:ok, uuid} <- Ecto.UUID.cast(hold_id),
         %AiCreditHold{account_id: ^id, mode: ^mode} = hold <- Repo.get(AiCreditHold, uuid) do
      {:ok, hold}
    else
      _ -> {:error, :not_found}
    end
  end

  defp writable do
    if StabileoBilling.mode() == "test",
      do: {:ok, "test"},
      else: {:error, :spend_controls_sandbox_only}
  end

  defp key(k) when is_binary(k) and byte_size(k) in 8..100, do: {:ok, k}

  defp key(_),
    do: {:error, {:validation, %{"idempotency_key" => ["must be 8 to 100 characters"]}}}

  defp operation(op) do
    if op in Estimates.operations(),
      do: {:ok, op},
      else: {:error, {:validation, %{"operation" => ["is not an operation"]}}}
  end

  defp amount(n) when is_integer(n) and n > 0, do: {:ok, n * @credit}

  defp amount(_),
    do: {:error, {:validation, %{"credits" => ["must be a whole number above zero"]}}}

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
