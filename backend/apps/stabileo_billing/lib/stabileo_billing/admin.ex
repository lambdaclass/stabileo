defmodule StabileoBilling.Admin do
  @moduledoc """
  What staff with the billing role read and do. Every change carries a reason and is audit-logged
  with who made it. A refund or a cancellation is asked of the provider; its credits move only when
  the provider's notification comes back, through the same path as any other.
  """

  import Ecto.Query

  alias StabileoAi.{CreditPolicy, Ledger}
  alias StabileoBilling.{Audit, Catalog, Fulfillment}
  alias StabileoBilling.Paddle.Payload
  alias StabileoRepo.{Features, Listing, Repo}

  alias StabileoRepo.Schemas.{
    Account,
    AdminAction,
    BillingAdjustment,
    BillingOrder,
    BillingSubscription,
    BillingTransaction
  }

  def overview do
    provider = StabileoBilling.provider()

    %{
      enabled: Features.billing_enabled?(),
      provider: StabileoBilling.provider_name(),
      configured: provider != nil,
      problem: StabileoBilling.problem(),
      mode: StabileoBilling.mode(),
      live_allowed: StabileoBilling.live_allowed?(),
      simulator: StabileoBilling.Simulator.available?(),
      policy: CreditPolicy.current("test"),
      live_policy: CreditPolicy.current("live"),
      live_undecided: CreditPolicy.undecided("live"),
      sales: %{test: Features.billing_sales("test"), live: Features.billing_sales("live")},
      policy_defaults: CreditPolicy.defaults("test")
    }
  end

  def subscriptions(params) do
    from(s in BillingSubscription, preload: [:account, price: :product])
    |> where([s], s.mode == ^mode(params))
    |> status(params["status"], &where(&1, [s], s.status == ^&2))
    |> account_search(params["search"])
    |> Listing.paginate(params, [:inserted_at, :current_period_end, :canceled_at], :inserted_at,
      default_dir: :desc
    )
  end

  def transactions(params) do
    from(t in BillingTransaction, preload: [:account, price: :product])
    |> where([t], t.mode == ^mode(params))
    |> status(params["status"], &where(&1, [t], t.status == ^&2))
    |> status(params["kind"], &where(&1, [t], t.kind == ^&2))
    |> account_search(params["search"])
    |> Listing.paginate(params, [:inserted_at, :billed_at, :total], :inserted_at,
      default_dir: :desc
    )
  end

  def adjustments(params) do
    from(a in BillingAdjustment)
    |> where([a], a.mode == ^mode(params))
    |> status(params["action"], &where(&1, [a], a.action == ^&2))
    |> status(params["status"], &where(&1, [a], a.status == ^&2))
    |> Listing.paginate(params, [:inserted_at, :amount], :inserted_at, default_dir: :desc)
  end

  @doc """
  AI holds, newest first, each with its events: what was reserved, each step run and charged or
  failed, how it closed and what was released. Filter by `status`, an account's email (`search`)
  or `account_id`.
  """
  def holds(params) do
    from(h in StabileoRepo.Schemas.AiCreditHold)
    |> where([h], h.mode == ^mode(params))
    |> status(params["status"], &where(&1, [h], h.status == ^&2))
    |> of_account(params["account_id"])
    |> account_search(params["search"])
    |> Listing.paginate(params, [:inserted_at, :reserved_micros], :inserted_at,
      default_dir: :desc
    )
    |> then(fn {rows, meta} -> {with_events(rows), meta} end)
  end

  defp of_account(query, nil), do: query

  defp of_account(query, id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> where(query, [h], h.account_id == ^uuid)
      :error -> where(query, false)
    end
  end

  defp with_events(holds) do
    ids = Enum.map(holds, & &1.id)

    events =
      from(e in StabileoRepo.Schemas.AiCreditHoldEvent,
        where: e.hold_id in ^ids,
        order_by: [asc: e.seq]
      )
      |> Repo.all()
      |> Enum.group_by(& &1.hold_id)

    Enum.map(holds, &Map.put(&1, :events, Map.get(events, &1.id, [])))
  end

  def orders(params) do
    from(o in BillingOrder)
    |> where([o], o.mode == ^mode(params))
    |> status(params["status"], &where(&1, [o], o.status == ^&2))
    |> Listing.paginate(params, [:inserted_at], :inserted_at, default_dir: :desc)
  end

  def audit(params) do
    from(a in AdminAction,
      where: like(a.action, "billing.%") or a.action == "ai.grant",
      preload: [:admin]
    )
    |> Listing.paginate(params, [:inserted_at], :inserted_at, default_dir: :desc)
  end

  @doc "Asks the provider for a refund. Credits come back when the provider confirms it."
  def refund(%Account{} = admin, transaction_id, params) do
    with {:ok, reason} <- Catalog.reason(params),
         {:ok, txn} <- get(BillingTransaction, transaction_id),
         {:ok, _mode} <- writable(txn.mode),
         {:ok, module} <- StabileoBilling.module_for(txn.provider),
         {:ok, request} <- refund_request(txn, params, reason),
         {:ok, request} <- with_line_item(request, txn, module) do
      StabileoBilling.Refunds.request(admin, txn, module, request, reason)
    end
  end

  defp refund_request(txn, %{"type" => "partial", "amount" => amount}, reason)
       when is_integer(amount) and amount > 0,
       do:
         {:ok,
          %{
            transaction_id: txn.external_id,
            type: :partial,
            amount: amount,
            item_id: nil,
            reason: reason
          }}

  defp refund_request(_txn, %{"type" => "partial"}, _reason),
    do: {:error, {:validation, %{"amount" => ["must be a whole number of cents above zero"]}}}

  defp refund_request(txn, _params, reason),
    do:
      {:ok,
       %{transaction_id: txn.external_id, type: :full, amount: nil, item_id: nil, reason: reason}}

  defp with_line_item(%{type: :partial, item_id: nil} = request, txn, module) do
    external =
      txn.price_id &&
        Repo.one(
          from(p in StabileoRepo.Schemas.BillingProviderPrice,
            where:
              p.price_id == ^txn.price_id and p.provider == ^txn.provider and p.mode == ^txn.mode,
            select: p.external_price_id
          )
        )

    item =
      txn.item_id ||
        with {:ok, raw} <- module.get_transaction(txn.external_id),
             do: StabileoBilling.Paddle.Payload.line_item_id(raw, external)

    if is_binary(item),
      do: {:ok, %{request | item_id: item}},
      else:
        {:error, {:validation, %{"amount" => ["the provider did not name the line to refund"]}}}
  end

  defp with_line_item(request, _txn, _module), do: {:ok, request}

  @doc """
  Gives back, after review, the credits a chargeback took once the chargeback was reversed. Needs
  a reason, is audit-logged, and happens once: asking again answers the same adjustment.
  """
  def restore_chargeback(%Account{} = admin, adjustment_id, params) do
    with {:ok, reason} <- Catalog.reason(params),
         {:ok, adj} <- get(BillingAdjustment, adjustment_id),
         {:ok, _mode} <- writable(adj.mode) do
      Audit.run(
        admin,
        "billing.chargeback_restore",
        fn -> Fulfillment.restore_chargeback(adj, admin.id) end,
        {"billing_adjustment", adj.id},
        &%{credits_micros: &1.credits_restored_micros, reason: reason}
      )
    end
  end

  @doc """
  Pairs a chargeback reversal with the chargeback it reverses, when Paddle's data could not tell
  which one it was (`chargeback_reversal_ambiguous` or `_unmatched`). Needs a reason and is
  audit-logged; it returns the money to the transaction and clears that chargeback's shortfall,
  but gives no credits back: restoring them is its own reviewed step.
  """
  def pair_reversal(%Account{} = admin, adjustment_id, params) do
    with {:ok, reason} <- Catalog.reason(params),
         {:ok, adj} <- get(BillingAdjustment, adjustment_id),
         {:ok, _mode} <- writable(adj.mode) do
      Audit.run(
        admin,
        "billing.chargeback_pair",
        fn -> Fulfillment.pair_reversal(adj, params["chargeback_id"]) end,
        {"billing_adjustment", adj.id},
        &%{chargeback_id: &1.reverses_adjustment_id, reason: reason}
      )
    end
  end

  @doc "Cancels a subscription at the provider, now or at the end of its period."
  def cancel_subscription(%Account{} = admin, id, params) do
    with {:ok, reason} <- Catalog.reason(params),
         {:ok, sub} <- get(BillingSubscription, id),
         {:ok, _mode} <- writable(sub.mode),
         {:ok, module} <- StabileoBilling.module_for(sub.provider) do
      effective = if params["immediately"] == true, do: :immediately, else: :next_billing_period

      Audit.run(
        admin,
        "billing.subscription_cancel",
        fn -> cancel_at_provider(module, sub, effective) end,
        {"billing_subscription", sub.id},
        %{effective: effective, reason: reason}
      )
    end
  end

  @doc "Adds or removes whole credits: `origin` admin, promo or compensation, optional `expires_at`."
  def grant(%Account{} = admin, params) do
    with {:ok, mode} <- writable(params["mode"]),
         credits when is_integer(credits) and credits != 0 <-
           params["credits"] ||
             {:error, {:validation, %{"credits" => ["must be a whole number other than zero"]}}},
         {:ok, reason} <- Catalog.reason(params) do
      Ledger.admin_grant_with(admin, params["account_id"], %{
        "amount_micros" => credits * StabileoBilling.credit_micros(),
        "note" => reason,
        "origin" => params["origin"],
        "expires_at" => params["expires_at"],
        "mode" => mode
      })
    end
  end

  def set_policy(%Account{} = admin, params) do
    with {:ok, mode} <- writable(params["mode"]),
         {:ok, reason} <- Catalog.reason(params),
         {:ok, policy} <- CreditPolicy.validate(params["policy"], mode) do
      Audit.run(
        admin,
        "billing.policy_set",
        fn -> save_policy(policy, mode) end,
        {"settings", "ai_credit_policy_#{mode}"},
        %{policy: policy, mode: mode, reason: reason}
      )
    end
  end

  @doc """
  Who may start a new purchase (`StabileoBilling.Sales`). The way to stop selling: turning billing
  off would also take the cancellation and the portal away from whoever already pays.
  """
  def set_sales(%Account{} = admin, params) do
    state = params["state"]

    with {:ok, mode} <- writable(params["mode"]),
         {:ok, reason} <- Catalog.reason(params),
         true <-
           state in Features.billing_sales_states() ||
             {:error, {:validation, %{"state" => ["must be closed, staff or open"]}}} do
      Audit.run(
        admin,
        "billing.sales_set",
        fn -> save_sales(state, mode) end,
        {"settings", "billing_sales_#{mode}"},
        %{state: state, mode: mode, reason: reason}
      )
    end
  end

  def set_enabled(%Account{} = admin, %{"enabled" => enabled} = params)
      when is_boolean(enabled) do
    with {:ok, reason} <- Catalog.reason(params) do
      Audit.run(
        admin,
        "billing.enabled_set",
        fn -> save_enabled(enabled) end,
        {"settings", "billing_enabled"},
        %{enabled: enabled, reason: reason}
      )
    end
  end

  def set_enabled(_admin, _params),
    do: {:error, {:validation, %{"enabled" => ["must be true or false"]}}}

  defp save_policy(policy, mode) do
    with {:ok, _} <- Features.set_ai_credit_policy(policy, mode), do: {:ok, policy}
  end

  @doc """
  The mode a staff change may touch: `test` when none is named, and `live` only once this build
  allows real money. Reading live data is never blocked; changing it is.
  """
  def writable(nil), do: {:ok, "test"}
  def writable("test"), do: {:ok, "test"}

  if StabileoBilling.live_allowed?() do
    def writable("live"), do: {:ok, "live"}
  else
    def writable("live"), do: {:error, :billing_live_locked}
  end

  def writable(_mode), do: {:error, {:validation, %{"mode" => ["is invalid"]}}}

  defp save_sales(state, mode) do
    with {:ok, _} <- Features.set_billing_sales(state, mode), do: {:ok, state}
  end

  defp save_enabled(enabled) do
    with {:ok, _} <- Features.set_billing_enabled(enabled), do: {:ok, enabled}
  end

  defp cancel_at_provider(module, sub, effective) do
    with {:ok, raw} <-
           module.cancel_subscription(sub.external_id, effective) |> or_provider_error(),
         {:ok, snapshot} <- Payload.subscription(raw) do
      Fulfillment.apply_subscription(sub.provider, sub.mode, snapshot)
    end
  end

  defp or_provider_error({:ok, raw}), do: {:ok, raw}
  defp or_provider_error({:error, reason}), do: {:error, provider_error(reason)}

  defp provider_error({:http_error, status, body}) when status in 400..499,
    do: {:billing_provider_refused, get_in(body, ["error", "detail"]) || "refused"}

  defp provider_error(_reason), do: :billing_provider_error

  defp mode(params),
    do: if(params["mode"] in ["live", "test"], do: params["mode"], else: StabileoBilling.mode())

  defp status(query, value, fun) when is_binary(value) and value != "", do: fun.(query, value)
  defp status(query, _value, _fun), do: query

  defp account_search(query, term) when is_binary(term) and term != "" do
    pattern = "%" <> String.replace(String.trim(term), ~r/[\\%_]/, "\\\\\\0") <> "%"
    ids = from(a in Account, where: ilike(a.email, ^pattern), select: a.id)
    where(query, [x], x.account_id in subquery(ids))
  end

  defp account_search(query, _term), do: query

  defp get(schema, id) do
    with {:ok, uuid} <- Ecto.UUID.cast(id),
         %{} = row <- Repo.get(schema, uuid) do
      {:ok, row}
    else
      _ -> {:error, :not_found}
    end
  end
end
