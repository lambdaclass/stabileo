defmodule StabileoBilling.Fulfillment do
  @moduledoc """
  Applies what a provider says about a transaction, a subscription or an adjustment. This is the
  only code that grants or takes back credits for money, and every caller (a notification, the
  browser coming back, reconciliation, a retry) goes through it, inside one database transaction.

  Credits come from the catalog's price version, never from an amount: tax, discounts and the
  currency the person paid in never change how many credits a product carries. A transaction
  grants only when it is `completed`, its price is one of ours in this mode, its unit price and
  currency match the version's, and its owner is the account that opened the checkout. Anything
  else is recorded and raised as an issue for staff, without credits.

  Each grant is keyed by its source (a pack's transaction, a subscription's period), so a repeated,
  late or raced notification grants nothing more.
  """

  import Ecto.Query

  alias StabileoAi.{CreditPolicy, Ledger}
  alias StabileoBilling.{Catalog, Faults, Issues}
  alias StabileoRepo.Repo

  alias StabileoRepo.Schemas.{
    AiCreditLot,
    BillingAdjustment,
    BillingCustomer,
    BillingOrder,
    BillingSubscription,
    BillingTransaction
  }

  @period_source "billing_subscription_period"
  @transaction_source "billing_transaction"

  @doc "Call inside a transaction. Answers the transaction row, or `{:error, :not_ready}` to be retried."
  def apply_transaction(provider, mode, txn) do
    with {:ok, owner} <- owner(provider, mode, txn),
         row = upsert_locked(provider, mode, txn.external_id),
         :ok <- Faults.check(:after_transaction_row) do
      price = matched_price(provider, mode, txn)
      kind = kind(txn, price)
      problem = owner.problem || problem(provider, mode, txn, kind, price)
      attrs = transaction_attrs(provider, mode, txn, owner, price, kind, row)
      row = if newer?(txn.updated_at, row.provider_updated_at), do: save!(row, attrs), else: row
      settle(provider, mode, row, price, txn, owner, problem)
    end
  end

  defp settle(provider, mode, row, _price, txn, owner, problem) when is_binary(problem) do
    Issues.open(provider, mode, problem, "transaction", txn.external_id, owner.account_id, %{
      price_id: Enum.map(txn.items, & &1.price_id),
      currency: txn.currency,
      total: txn.total
    })

    {:ok, row}
  end

  defp settle(
         provider,
         mode,
         %{status: "completed", credits_granted_micros: 0} = row,
         price,
         txn,
         owner,
         nil
       ),
       do: grant(provider, mode, row, price, txn, owner)

  defp settle(_provider, _mode, row, _price, _txn, owner, nil) do
    close_order(owner.order, row)
    {:ok, row}
  end

  defp transaction_attrs(provider, mode, txn, owner, price, kind, row) do
    txn
    |> Map.take([
      :origin,
      :currency,
      :fee,
      :earnings,
      :payout_currency,
      :payout_total,
      :payout_fee,
      :payout_earnings,
      :invoice_number
    ])
    |> Map.merge(%{
      account_id: owner.account_id,
      order_id: owner.order && owner.order.id,
      subscription_id: local_subscription_id(provider, mode, txn.subscription_id),
      price_id: price && price.id,
      kind: kind,
      status: status(txn),
      subtotal: txn.subtotal || 0,
      discount: txn.discount || 0,
      tax: txn.tax || 0,
      total: txn.total || 0,
      country: txn.country || row.country,
      period_start: truncate(txn.period_start),
      period_end: truncate(txn.period_end),
      billed_at: truncate(txn.billed_at),
      provider_updated_at: txn.updated_at
    })
  end

  defp status(%{status: status, payment_failed?: true}) when status in ["ready", "billed"],
    do: "failed"

  defp status(%{status: status}), do: status

  defp owner(provider, mode, txn) do
    order = order(provider, mode, txn.custom_data["order_id"])
    by_customer = customer_account(provider, mode, txn.customer_id)
    by_subscription = subscription_account(provider, mode, txn.subscription_id)
    account_id = (order && order.account_id) || by_subscription || by_customer

    if account_id,
      do:
        {:ok,
         %{
           account_id: account_id,
           order: order,
           problem: owner_problem(account_id, by_customer, txn)
         }},
      else: {:error, :not_ready}
  end

  defp owner_problem(account_id, by_customer, txn) do
    claimed = txn.custom_data["account_id"]

    if (by_customer && by_customer != account_id) or
         (is_binary(claimed) and claimed != account_id),
       do: "owner_mismatch"
  end

  defp order(provider, mode, id) when is_binary(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} ->
        Repo.one(
          from(o in BillingOrder,
            where: o.id == ^uuid and o.provider == ^provider and o.mode == ^mode
          )
        )

      :error ->
        nil
    end
  end

  defp order(_provider, _mode, _id), do: nil

  defp customer_account(provider, mode, id) when is_binary(id) do
    Repo.one(
      from(c in BillingCustomer,
        where: c.provider == ^provider and c.mode == ^mode and c.external_id == ^id,
        select: c.account_id
      )
    )
  end

  defp customer_account(_provider, _mode, _id), do: nil

  defp subscription_account(provider, mode, id) when is_binary(id) do
    Repo.one(
      from(s in BillingSubscription,
        where: s.provider == ^provider and s.mode == ^mode and s.external_id == ^id,
        select: s.account_id
      )
    )
  end

  defp subscription_account(_provider, _mode, _id), do: nil

  defp local_subscription_id(provider, mode, id) when is_binary(id) do
    Repo.one(
      from(s in BillingSubscription,
        where: s.provider == ^provider and s.mode == ^mode and s.external_id == ^id,
        select: s.id
      )
    )
  end

  defp local_subscription_id(_provider, _mode, _id), do: nil

  defp upsert_locked(provider, mode, external_id) do
    Repo.insert_all(
      BillingTransaction,
      [
        %{
          id: Ecto.UUID.generate(),
          provider: provider,
          mode: mode,
          external_id: external_id,
          kind: "other",
          status: "draft",
          inserted_at: now(),
          updated_at: now()
        }
      ],
      on_conflict: :nothing,
      conflict_target: [:provider, :mode, :external_id]
    )

    Repo.one!(
      from(t in BillingTransaction,
        where: t.provider == ^provider and t.mode == ^mode and t.external_id == ^external_id,
        lock: "FOR UPDATE"
      )
    )
  end

  defp matched_price(provider, mode, txn) do
    txn.items
    |> Enum.map(&Catalog.by_external(provider, mode, &1.price_id))
    |> Enum.reject(&is_nil/1)
    |> List.last()
  end

  defp kind(_txn, %{product: %{kind: "credit_pack"}}), do: "credit_pack"
  defp kind(%{origin: "subscription_recurring"}, _price), do: "subscription_renewal"
  defp kind(%{origin: "subscription_update"}, _price), do: "subscription_change"
  defp kind(%{origin: "subscription_payment_method_change"}, _price), do: "payment_method"
  defp kind(%{subscription_id: id}, _price) when is_binary(id), do: "subscription_first"
  defp kind(_txn, %{product: %{kind: "plan"}}), do: "subscription_first"
  defp kind(_txn, _price), do: "other"

  defp problem(_provider, _mode, _txn, "payment_method", _price), do: nil
  defp problem(_provider, _mode, _txn, _kind, nil), do: "unknown_price"
  defp problem(_provider, _mode, _txn, "subscription_change", _price), do: nil

  defp problem(provider, mode, txn, _kind, price) do
    item = Enum.find(txn.items, &(Catalog.by_external(provider, mode, &1.price_id) != nil))

    cond do
      item.quantity != 1 -> "amount_mismatch"
      item.unit_currency && item.unit_currency != price.currency -> "currency_mismatch"
      item.unit_amount && item.unit_amount != price.unit_amount -> "amount_mismatch"
      true -> nil
    end
  end

  defp grant(provider, mode, row, price, txn, owner) do
    case credits_for(provider, mode, row, price, txn) do
      {0, _lot} ->
        close_order(owner.order, row)
        {:ok, row}

      {micros, lot} ->
        balance = Ledger.lock(owner.account_id, mode)

        if Ledger.lot_for(mode, lot.source_type, lot.source_id),
          do: {:ok, tap(row, &close_order(owner.order, &1))},
          else: post_grant(balance, provider, row, price, owner, micros, lot)
    end
  end

  defp post_grant(balance, provider, row, price, owner, micros, lot) do
    end_previous_periods(balance, provider, row, lot)
    kind = if price.product.kind == "credit_pack", do: "purchase", else: "subscription_grant"
    attrs = %{source: "billing:" <> provider, external_id: row.external_id, lot: lot}

    with {:ok, entry, balance} <- Ledger.post(balance, kind, micros, attrs),
         {:ok, _balance} <- Ledger.expire_due(balance) do
      granted = Repo.get_by!(AiCreditLot, ledger_entry_id: entry.id)
      row = save!(row, %{credits_granted_micros: micros, lot_id: granted.id})
      close_order(owner.order, row)
      {:ok, row}
    end
  end

  defp credits_for(provider, _mode, row, %{product: %{kind: "credit_pack"}} = price, _txn) do
    granted_at = row.billed_at || DateTime.utc_now()

    {price.credits * StabileoBilling.credit_micros(),
     %{
       origin: "purchase",
       expires_at: CreditPolicy.price_expiry(price.credit_expiry, granted_at, nil),
       source_type: @transaction_source,
       source_id: provider <> ":" <> row.external_id
     }}
  end

  defp credits_for(provider, mode, row, price, txn) when row.kind == "subscription_change" do
    case {CreditPolicy.get("plan_change_credits"), subscription_period(provider, mode, txn)} do
      {"prorated_difference", %{key: key, start: start, finish: finish}} ->
        already = period_granted(mode, key)
        full = price.credits * StabileoBilling.credit_micros()
        fraction = remaining_fraction(txn.period_start || DateTime.utc_now(), start, finish)
        micros = max(0, trunc((full - already) * fraction))

        {micros,
         %{
           origin: "subscription",
           expires_at: finish,
           source_type: @period_source,
           source_id: key <> ":change:" <> row.external_id
         }}

      _ ->
        {0, nil}
    end
  end

  defp credits_for(provider, _mode, row, price, txn)
       when row.kind in ["subscription_first", "subscription_renewal"] do
    finish = truncate(txn.period_end)

    if is_binary(txn.subscription_id) and finish do
      {price.credits * StabileoBilling.credit_micros(),
       %{
         origin: "subscription",
         expires_at:
           CreditPolicy.price_expiry(
             price.credit_expiry,
             txn.period_start || DateTime.utc_now(),
             finish
           ),
         source_type: @period_source,
         source_id: period_key(provider, txn.subscription_id, finish)
       }}
    else
      {0, nil}
    end
  end

  defp credits_for(_provider, _mode, _row, _price, _txn), do: {0, nil}

  defp period_key(provider, subscription, finish),
    do: "#{provider}:#{subscription}:#{DateTime.to_unix(finish)}"

  defp subscription_period(provider, mode, txn) do
    with id when is_binary(id) <- txn.subscription_id,
         %BillingSubscription{current_period_start: start, current_period_end: finish}
         when not is_nil(start) and not is_nil(finish) <-
           Repo.get_by(BillingSubscription, provider: provider, mode: mode, external_id: id) do
      %{key: period_key(provider, id, finish), start: start, finish: finish}
    else
      _ -> nil
    end
  end

  defp period_granted(mode, key) do
    Repo.one(
      from(l in AiCreditLot,
        where:
          l.mode == ^mode and l.source_type == @period_source and like(l.source_id, ^(key <> "%")),
        select: coalesce(sum(l.granted_micros), 0)
      )
    )
    |> then(fn
      %Decimal{} = d -> Decimal.to_integer(d)
      n -> n
    end)
  end

  defp remaining_fraction(from, start, finish) do
    total = DateTime.diff(finish, start)
    left = DateTime.diff(finish, from)
    if total > 0, do: min(1.0, max(0.0, left / total)), else: 0.0
  end

  defp end_previous_periods(balance, _provider, row, %{
         source_type: @period_source,
         source_id: key
       })
       when row.kind == "subscription_renewal" do
    prefix = key |> String.split(":") |> Enum.take(2) |> Enum.join(":")
    starts = earliest(row.period_start, DateTime.utc_now())

    ids =
      Repo.all(
        from(l in AiCreditLot,
          where:
            l.account_id == ^balance.account_id and l.mode == ^balance.mode and
              l.source_type == @period_source and like(l.source_id, ^(prefix <> ":%")) and
              not like(l.source_id, ^(key <> "%")),
          select: l.source_id
        )
      )

    if ids != [], do: Ledger.end_lots(balance, @period_source, ids, starts)
    :ok
  end

  defp end_previous_periods(_balance, _provider, _row, _lot), do: :ok

  defp earliest(nil, now), do: now
  defp earliest(at, now), do: Enum.min([at, now], DateTime)

  defp close_order(%BillingOrder{status: "open"} = order, %BillingTransaction{status: "completed"}) do
    order
    |> BillingOrder.update_changeset(%{status: "completed", completed_at: now()})
    |> Repo.update!()
  end

  defp close_order(%BillingOrder{status: "open"} = order, %BillingTransaction{status: "canceled"}) do
    order |> BillingOrder.update_changeset(%{status: "canceled"}) |> Repo.update!()
  end

  defp close_order(_order, _row), do: :ok

  @doc "Call inside a transaction. A snapshot older than the one kept is skipped."
  def apply_subscription(provider, mode, sub) do
    existing =
      Repo.one(
        from(s in BillingSubscription,
          where:
            s.provider == ^provider and s.mode == ^mode and s.external_id == ^sub.external_id,
          lock: "FOR UPDATE"
        )
      )

    account_id = subscription_owner(provider, mode, sub, existing)

    cond do
      is_nil(account_id) -> {:error, :not_ready}
      stale?(sub, existing) -> {:ok, existing}
      true -> save_subscription(provider, mode, sub, existing, account_id)
    end
  end

  defp subscription_owner(_provider, _mode, _sub, %BillingSubscription{account_id: id}), do: id

  defp subscription_owner(provider, mode, sub, nil) do
    customer_account(provider, mode, sub.customer_id) ||
      order_account(provider, mode, sub.custom_data["order_id"])
  end

  defp stale?(_sub, nil), do: false
  defp stale?(sub, existing), do: not newer?(sub.updated_at, existing.provider_updated_at)

  defp save_subscription(provider, mode, sub, existing, account_id) do
    price = Catalog.by_external(provider, mode, sub.price_id)

    attrs =
      sub
      |> Map.take([:external_id, :status, :cancel_at_period_end, :scheduled_change])
      |> Map.merge(%{
        account_id: account_id,
        provider: provider,
        mode: mode,
        price_id: price && price.id,
        external_price_id: sub.price_id,
        current_period_start: truncate(sub.period_start),
        current_period_end: truncate(sub.period_end),
        started_at: truncate(sub.started_at),
        canceled_at: truncate(sub.canceled_at),
        provider_updated_at: sub.updated_at
      })

    {:ok, saved} =
      (existing || %BillingSubscription{})
      |> BillingSubscription.changeset(attrs)
      |> Repo.insert_or_update()

    if is_nil(price),
      do:
        Issues.open(
          provider,
          mode,
          "unknown_price",
          "subscription",
          sub.external_id,
          account_id,
          %{price_id: sub.price_id}
        )

    duplicate_check(saved)
    link_order(provider, mode, sub.custom_data["order_id"], saved)
    ended(existing, saved)
    moved_on(saved)
    {:ok, saved}
  end

  defp order_account(provider, mode, id) do
    case order(provider, mode, id) do
      %BillingOrder{account_id: account_id} -> account_id
      nil -> nil
    end
  end

  defp duplicate_check(%BillingSubscription{status: status} = saved) do
    if status in BillingSubscription.live_statuses() do
      others =
        Repo.all(
          from(s in BillingSubscription,
            where:
              s.account_id == ^saved.account_id and s.mode == ^saved.mode and s.id != ^saved.id and
                s.status in ^BillingSubscription.live_statuses(),
            select: s.external_id
          )
        )

      if others != [],
        do:
          Issues.open(
            saved.provider,
            saved.mode,
            "duplicate_subscription",
            "subscription",
            saved.external_id,
            saved.account_id,
            %{others: others}
          )
    end
  end

  defp link_order(provider, mode, order_id, saved) do
    case order(provider, mode, order_id) do
      %BillingOrder{subscription_id: nil} = order ->
        order |> Ecto.Changeset.change(subscription_id: saved.id) |> Repo.update!()

      _ ->
        :ok
    end
  end

  defp ended(
         %BillingSubscription{status: before},
         %BillingSubscription{status: "canceled"} = saved
       )
       when before != "canceled" do
    immediate? =
      saved.canceled_at && saved.current_period_end &&
        DateTime.compare(saved.canceled_at, saved.current_period_end) == :lt

    if immediate? and CreditPolicy.get("end_period_credits_on_immediate_cancel") do
      balance = Ledger.lock(saved.account_id, saved.mode)
      prefix = "#{saved.provider}:#{saved.external_id}:"

      ids =
        Repo.all(
          from(l in AiCreditLot,
            where:
              l.account_id == ^saved.account_id and l.mode == ^saved.mode and
                l.source_type == @period_source and like(l.source_id, ^(prefix <> "%")),
            select: l.source_id
          )
        )

      if ids != [] do
        Ledger.end_lots(balance, @period_source, ids, saved.canceled_at)
        {:ok, _} = Ledger.expire_due(balance)
      end
    end

    :ok
  end

  defp ended(_before, _saved), do: :ok

  defp moved_on(
         %BillingSubscription{current_period_start: start, current_period_end: finish} = saved
       )
       when not is_nil(start) and not is_nil(finish) do
    key = period_key(saved.provider, saved.external_id, finish)
    prefix = "#{saved.provider}:#{saved.external_id}:"

    ids =
      Repo.all(
        from(l in AiCreditLot,
          where:
            l.account_id == ^saved.account_id and l.mode == ^saved.mode and l.remaining_micros > 0 and
              l.source_type == @period_source and like(l.source_id, ^(prefix <> "%")) and
              not like(l.source_id, ^(key <> "%")),
          select: l.source_id
        )
      )

    if ids != [] do
      balance = Ledger.lock(saved.account_id, saved.mode)
      Ledger.end_lots(balance, @period_source, ids, earliest(start, DateTime.utc_now()))
      {:ok, _} = Ledger.expire_due(balance)
    end

    :ok
  end

  defp moved_on(_saved), do: :ok

  @doc """
  Call inside a transaction. A refund takes back credits in proportion to the money returned, a
  chargeback all of them; either may leave the balance below zero when they were already spent.
  A chargeback reversed restores nothing by itself: staff decide, as with Stripe.
  """
  def apply_adjustment(provider, mode, adj) do
    txn =
      Repo.one(
        from(t in BillingTransaction,
          where:
            t.provider == ^provider and t.mode == ^mode and t.external_id == ^adj.transaction_id,
          lock: "FOR UPDATE"
        )
      )

    if is_nil(txn) or (txn.credits_granted_micros == 0 and txn.status != "completed") do
      {:error, :not_ready}
    else
      row =
        (Repo.get_by(BillingAdjustment,
           provider: provider,
           mode: mode,
           external_id: adj.external_id
         ) ||
           %BillingAdjustment{})
        |> BillingAdjustment.changeset(%{
          transaction_id: txn.id,
          account_id: txn.account_id,
          provider: provider,
          mode: mode,
          external_id: adj.external_id,
          action: adj.action,
          type: adj.type,
          status: adj.status,
          currency: adj.currency,
          amount: adj.amount,
          tax: adj.tax,
          reason: adj.reason
        })
        |> Repo.insert_or_update!()

      take_back(provider, mode, txn, row)
    end
  end

  defp take_back(
         provider,
         mode,
         txn,
         %BillingAdjustment{applied_at: nil, status: "approved", action: action} = adj
       )
       when action in ["refund", "chargeback"] do
    credits = reversal_credits(txn, adj)
    balance = Ledger.lock(txn.account_id, mode)
    kind = if action == "chargeback", do: "chargeback", else: "refund"

    posted =
      if credits > 0,
        do:
          Ledger.post(balance, kind, -credits, %{
            source: "billing:" <> provider,
            external_id: adj.external_id,
            from_lot_id: txn.lot_id
          }),
        else: {:ok, nil, balance}

    with {:ok, _entry, _balance} <- posted do
      txn
      |> BillingTransaction.changeset(%{
        refunded_amount: txn.refunded_amount + adj.amount,
        credits_reversed_micros: txn.credits_reversed_micros + credits
      })
      |> Repo.update!()

      if action == "chargeback",
        do:
          Issues.open(
            provider,
            mode,
            "chargeback",
            "transaction",
            txn.external_id,
            txn.account_id,
            %{adjustment: adj.external_id, amount: adj.amount}
          )

      adj
      |> Ecto.Changeset.change(credits_reversed_micros: credits, applied_at: now())
      |> Repo.update()
    end
  end

  defp take_back(provider, mode, txn, %BillingAdjustment{action: action} = adj)
       when action in ["chargeback_reverse", "chargeback_warning"] do
    Issues.open(provider, mode, "chargeback", "transaction", txn.external_id, txn.account_id, %{
      adjustment: adj.external_id,
      action: action
    })

    {:ok, adj}
  end

  defp take_back(_provider, _mode, _txn, adj), do: {:ok, adj}

  defp reversal_credits(txn, adj) do
    left = max(0, txn.credits_granted_micros - txn.credits_reversed_micros)

    policy =
      CreditPolicy.get(
        if adj.action == "chargeback", do: "chargeback_credits", else: "refund_credits"
      )

    cond do
      policy == "all_granted" or adj.type == "full" -> left
      txn.total > 0 -> min(left, div(txn.credits_granted_micros * adj.amount, txn.total))
      true -> 0
    end
  end

  defp save!(row, attrs), do: row |> BillingTransaction.changeset(attrs) |> Repo.update!()

  defp newer?(nil, _kept), do: true
  defp newer?(_incoming, nil), do: true
  defp newer?(incoming, kept), do: DateTime.compare(incoming, kept) != :lt

  defp truncate(nil), do: nil
  defp truncate(%DateTime{} = at), do: DateTime.truncate(at, :second)

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)

  def period_source, do: @period_source
  def transaction_source, do: @transaction_source
end
