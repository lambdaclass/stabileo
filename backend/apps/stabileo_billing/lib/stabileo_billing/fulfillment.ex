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
  alias StabileoBilling.{Catalog, Faults, Issues, Periods, Validation}
  alias StabileoBilling.Workers.EnrichTransaction
  alias StabileoRepo.Repo

  alias StabileoRepo.Schemas.{
    AiCreditAllocation,
    AiCreditLot,
    BillingAdjustment,
    BillingCustomer,
    BillingOrder,
    BillingSubscription,
    BillingTransaction
  }

  @transaction_source "billing_transaction"

  @doc """
  Call inside a transaction. Answers the transaction row; `{:error, :not_ready}` when what it needs
  is not known yet, and `{:error, {:incomplete, fields}}` when the provider left out a field that
  decides credits, to be asked again.
  """
  def apply_transaction(provider, mode, txn) do
    with {:ok, owner} <- owner(provider, mode, txn),
         row = upsert_locked(provider, mode, txn.external_id),
         :ok <- Faults.check(:after_transaction_row) do
      subscription = local_subscription(provider, mode, txn.subscription_id)

      verdict =
        if owner.problem,
          do: {:issue, owner.problem, %{}},
          else: Validation.check(provider, mode, txn, owner, subscription)

      if newer?(txn.updated_at, row.provider_updated_at) do
        attrs = transaction_attrs(provider, mode, txn, owner, verdict, subscription, row)
        row = save!(row, attrs)
        EnrichTransaction.enqueue(row)
        settle(provider, mode, row, txn, owner, verdict)
      else
        {:ok, row}
      end
    end
  end

  defp settle(provider, mode, row, txn, owner, {:issue, code, details}) do
    Issues.open(
      provider,
      mode,
      code,
      "transaction",
      txn.external_id,
      owner.account_id,
      Map.merge(
        %{
          price_id: Enum.map(txn.items, & &1.price_id),
          currency: txn.currency,
          total: txn.total
        },
        details
      )
    )

    {:ok, row}
  end

  defp settle(_provider, _mode, _row, _txn, _owner, {:incomplete, fields}),
    do: {:error, {:incomplete, fields}}

  defp settle(_provider, _mode, _row, _txn, _owner, {:not_ready, _why}), do: {:error, :not_ready}

  defp settle(provider, mode, %{status: "completed"} = row, txn, owner, {:ok, verdict}) do
    case verdict.kind do
      "credit_pack" ->
        grant_pack(provider, mode, row, verdict.price, owner)

      kind when kind in ["subscription_first", "subscription_renewal"] ->
        grant_period(provider, mode, row, verdict.price, txn, owner)

      "subscription_change" ->
        grant_change(provider, mode, row, txn, owner)

      _ ->
        {:ok, tap(row, &close_order(owner.order, &1))}
    end
  end

  defp settle(_provider, _mode, row, _txn, owner, {:ok, _verdict}) do
    close_order(owner.order, row)
    {:ok, row}
  end

  defp transaction_attrs(provider, mode, txn, owner, verdict, subscription, row) do
    txn
    |> amounts()
    |> Map.merge(links(provider, mode, txn, owner, subscription))
    |> Map.merge(matched(txn, verdict, row))
    |> then(&if(is_nil(&1.country), do: Map.delete(&1, :country), else: &1))
  end

  defp matched(_txn, {:ok, v}, row) do
    %{
      kind: v.kind,
      price_id: (v.price && v.price.id) || row.price_id,
      item_id: (v.item && v.item[:item_id]) || row.item_id
    }
  end

  defp matched(txn, _verdict, _row), do: %{kind: Validation.kind(txn)}

  defp links(provider, mode, txn, owner, subscription) do
    %{
      account_id: owner.account_id,
      order_id: owner.order && owner.order.id,
      subscription_id:
        (subscription && subscription.id) ||
          local_subscription_id(provider, mode, txn.subscription_id),
      external_subscription_id: txn.subscription_id
    }
  end

  defp amounts(txn) do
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
      status: status(txn),
      subtotal: txn.subtotal || 0,
      discount: txn.discount || 0,
      tax: txn.tax || 0,
      total: txn.total || 0,
      country: txn.country,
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

    if (is_binary(by_customer) and by_customer != account_id) or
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

  defp local_subscription(provider, mode, id) when is_binary(id) do
    Repo.one(
      from(s in BillingSubscription,
        where: s.provider == ^provider and s.mode == ^mode and s.external_id == ^id
      )
    )
  end

  defp local_subscription(_provider, _mode, _id), do: nil

  defp grant_pack(provider, mode, row, price, owner) do
    granted_at = row.billed_at || StabileoRepo.Clock.utc_now()

    lot = %{
      origin: "purchase",
      expires_at: CreditPolicy.price_expiry(price.credit_expiry, granted_at, nil),
      source_type: @transaction_source,
      source_id: provider <> ":" <> row.external_id
    }

    balance = Ledger.lock(owner.account_id, mode)

    grant_pack_once(
      balance,
      provider,
      row,
      owner,
      "purchase",
      price.credits * StabileoBilling.credit_micros(),
      lot
    )
  end

  defp grant_period(provider, mode, row, price, txn, owner) do
    start = truncate(txn.period_start)
    finish = truncate(txn.period_end)
    sub = txn.subscription_id
    balance = Ledger.lock(owner.account_id, mode)
    key = Periods.key(provider, sub, start, finish)
    canceled = Periods.canceled_at(local_subscription(provider, mode, sub))

    cond do
      Ledger.granted?(mode, Periods.source(), key) ->
        {:ok, tap(row, &close_order(owner.order, &1))}

      Periods.under_cancel(canceled, mode, start, finish) == :none ->
        {:ok, tap(row, &close_order(owner.order, &1))}

      true ->
        Periods.end_earlier(balance, provider, sub, start)

        {:ends, ends} =
          Periods.under_cancel(
            canceled,
            mode,
            start,
            Periods.end_of(balance, provider, sub, start, finish)
          )

        lot = %{
          origin: "subscription",
          expires_at:
            earliest(CreditPolicy.price_expiry(price.credit_expiry, start, finish), ends),
          source_type: Periods.source(),
          source_id: key
        }

        grant_once(
          balance,
          provider,
          row,
          owner,
          "subscription_grant",
          price.credits * StabileoBilling.credit_micros(),
          lot,
          start
        )
    end
  end

  defp grant_change(provider, mode, row, txn, owner) do
    balance = Ledger.lock(owner.account_id, mode)
    change_start = truncate(txn.period_start)

    base =
      balance
      |> Periods.grants(provider, txn.subscription_id)
      |> Enum.reject(&Periods.change?(&1.source_id))
      |> Enum.find(
        &(DateTime.compare(&1.start, change_start) != :gt and
            DateTime.compare(change_start, &1.finish) == :lt)
      )

    cond do
      is_nil(base) ->
        {:error, :not_ready}

      CreditPolicy.get("plan_change_credits", mode) != "prorated_difference" ->
        {:ok, tap(row, &close_order(owner.order, &1))}

      true ->
        top_up(balance, provider, mode, row, txn, owner, base)
    end
  end

  defp top_up(balance, provider, mode, row, txn, owner, base) do
    base_key = base.source_id
    sub = txn.subscription_id
    change_start = truncate(txn.period_start)
    canceled = Periods.canceled_at(local_subscription(provider, mode, sub))

    owed = Periods.owed(segments(provider, mode, sub, base), base.start, base.finish)
    delta = max(0, owed - Periods.granted(balance, provider, sub, base_key))
    key = Periods.change_key(base_key, row.external_id)

    case Periods.under_cancel(canceled, mode, change_start, base.expires_at || base.finish) do
      _ when delta == 0 ->
        {:ok, tap(row, &close_order(owner.order, &1))}

      :none ->
        {:ok, tap(row, &close_order(owner.order, &1))}

      {:ends, ends} ->
        if Ledger.granted?(mode, Periods.source(), key) do
          {:ok, tap(row, &close_order(owner.order, &1))}
        else
          lot = %{
            origin: "subscription",
            expires_at: ends,
            source_type: Periods.source(),
            source_id: key
          }

          grant_once(
            balance,
            provider,
            row,
            owner,
            "subscription_grant",
            delta,
            lot,
            Enum.max([change_start, base.start], DateTime)
          )
        end
    end
  end

  defp segments(provider, mode, subscription, base) do
    changes =
      Repo.all(
        from(t in BillingTransaction,
          join: p in assoc(t, :price),
          where:
            t.provider == ^provider and t.mode == ^mode and
              t.external_subscription_id == ^subscription and
              t.kind == "subscription_change" and t.status == "completed" and
              t.period_start >= ^base.start and t.period_start < ^base.finish,
          order_by: [asc: t.period_start, asc: t.external_id],
          select: {t.period_start, p.credits}
        )
      )

    [
      {base.start, base.granted}
      | Enum.map(changes, fn {at, credits} -> {at, credits * StabileoBilling.credit_micros()} end)
    ]
  end

  defp grant_pack_once(balance, provider, row, owner, kind, micros, lot),
    do: grant_once(balance, provider, row, owner, kind, micros, lot, StabileoRepo.Clock.utc_now())

  defp grant_once(balance, provider, row, owner, kind, micros, lot, starts_at) do
    if Ledger.granted?(balance.mode, lot.source_type, lot.source_id) do
      {:ok, tap(row, &close_order(owner.order, &1))}
    else
      attrs = %{source: "billing:" <> provider, external_id: row.external_id, lot: lot}

      with {:ok, _how, balance} <- Ledger.grant_from(balance, kind, micros, starts_at, attrs),
           {:ok, _balance} <- Ledger.expire_due(balance) do
        lot_row = Ledger.lot_for(balance.mode, lot.source_type, lot.source_id)

        row =
          save!(row, %{
            credits_granted_micros: row.credits_granted_micros + micros,
            lot_id: row.lot_id || (lot_row && lot_row.id)
          })

        close_order(owner.order, row)
        {:ok, row}
      end
    end
  end

  defp earliest(nil, other), do: other
  defp earliest(at, other), do: Enum.min([at, other], DateTime)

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
    before =
      existing &&
        Map.take(existing, [:status, :current_period_end])
        |> then(&struct(BillingSubscription, &1))

    {price, external_price} = plan_of(provider, mode, sub.price_ids, existing)

    attrs =
      sub
      |> Map.take([:external_id, :status, :cancel_at_period_end, :scheduled_change])
      |> Map.merge(%{
        account_id: account_id,
        provider: provider,
        mode: mode,
        price_id: price && price.id,
        external_price_id: external_price,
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
          %{price_ids: sub.price_ids}
        )

    duplicate_check(saved)
    link_order(provider, mode, sub.custom_data["order_id"], saved)
    ended(before, saved)
    moved_on(saved)
    {:ok, saved}
  end

  defp plan_of(provider, mode, price_ids, existing) do
    plans =
      for id <- price_ids,
          price = Catalog.by_external(provider, mode, id),
          price && price.product.kind == "plan",
          do: {price, id}

    case plans do
      [one] ->
        one

      [] ->
        {nil, List.first(price_ids)}

      several ->
        Enum.find(several, {nil, nil}, fn {_p, id} ->
          existing && id == existing.external_price_id
        end)
    end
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

  defp ended(_before, %BillingSubscription{} = saved) do
    case Periods.canceled_at(saved) do
      nil ->
        :ok

      at ->
        balance = Ledger.lock(saved.account_id, saved.mode)
        Periods.cancel(balance, saved.provider, saved.external_id, at)
        {:ok, _} = Ledger.expire_due(balance)
        :ok
    end
  end

  defp moved_on(
         %BillingSubscription{current_period_start: %DateTime{} = start, status: status} = saved
       )
       when status in ["active", "trialing", "past_due"] do
    balance = Ledger.lock(saved.account_id, saved.mode)

    if Periods.end_earlier(balance, saved.provider, saved.external_id, start) > 0,
      do: {:ok, _} = Ledger.expire_due(balance)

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

    existing = existing_adjustment(provider, mode, adj)

    cond do
      is_nil(txn) or (txn.credits_granted_micros == 0 and txn.status != "completed") ->
        {:error, :not_ready}

      existing && not newer?(adj.updated_at, existing.provider_updated_at) ->
        {:ok, existing}

      true ->
        record_adjustment(provider, mode, txn, existing, adj)
    end
  end

  defp record_adjustment(provider, mode, txn, existing, adj) do
    row =
      (existing || %BillingAdjustment{})
      |> BillingAdjustment.changeset(%{
        transaction_id: txn.id,
        account_id: txn.account_id,
        provider: provider,
        mode: mode,
        external_id: adj.external_id,
        action: adj.action,
        type: adj.type,
        status: settled_status(existing, adj.status),
        currency: adj.currency,
        amount: adj.amount,
        tax: adj.tax,
        reason: adj.reason,
        provider_updated_at: adj.updated_at
      })
      |> Repo.insert_or_update!()

    take_back(provider, mode, txn, row)
  end

  defp existing_adjustment(provider, mode, adj),
    do:
      Repo.get_by(BillingAdjustment, provider: provider, mode: mode, external_id: adj.external_id)

  @final ~w(approved rejected reversed)

  defp settled_status(%BillingAdjustment{status: kept}, incoming)
       when kept in @final and incoming not in @final,
       do: kept

  defp settled_status(_existing, incoming), do: incoming

  defp take_back(
         provider,
         mode,
         txn,
         %BillingAdjustment{applied_at: nil, status: "approved", action: action} = adj
       )
       when action in ["refund", "chargeback"] do
    wanted = reversal_credits(txn, adj)
    balance = Ledger.lock(txn.account_id, mode)

    with {:ok, taken} <- take(balance, provider, txn, adj, wanted) do
      unrecovered = wanted - taken

      txn
      |> BillingTransaction.changeset(%{
        refunded_amount: txn.refunded_amount + adj.amount,
        credits_reversed_micros: txn.credits_reversed_micros + taken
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
            %{
              adjustment: adj.external_id,
              amount: adj.amount
            }
          )

      if unrecovered > 0,
        do:
          Issues.open(
            provider,
            mode,
            "refund_unrecovered",
            "adjustment",
            adj.external_id,
            txn.account_id,
            %{
              transaction: txn.external_id,
              action: action,
              credits_wanted_micros: wanted,
              credits_taken_micros: taken,
              credits_unrecovered_micros: unrecovered
            }
          )

      adj
      |> Ecto.Changeset.change(
        credits_reversed_micros: taken,
        credits_unrecovered_micros: unrecovered,
        applied_at: now()
      )
      |> Repo.update()
    end
  end

  defp take_back(provider, mode, txn, %BillingAdjustment{action: action} = adj)
       when action in ["chargeback_reverse", "chargeback_warning"] do
    kind = if action == "chargeback_reverse", do: "chargeback_reversed", else: "chargeback"

    Issues.open(provider, mode, kind, "transaction", txn.external_id, txn.account_id, %{
      adjustment: adj.external_id,
      action: action
    })

    {:ok, adj}
  end

  defp take_back(_provider, _mode, _txn, adj), do: {:ok, adj}

  @restore_source "billing_chargeback_restore"

  @doc """
  Call inside a transaction. Gives back the credits a chargeback took, once a reversal of it is on
  record: what staff decide after reviewing it, never automatic. The credits go into a lot that ends
  when the purchase's own lot ended. A second call finds them already given and changes nothing.
  """
  def restore_chargeback(%BillingAdjustment{action: "chargeback"} = adj, admin_id) do
    txn =
      Repo.one!(
        from(t in BillingTransaction, where: t.id == ^adj.transaction_id, lock: "FOR UPDATE")
      )

    adj = Repo.one!(from(a in BillingAdjustment, where: a.id == ^adj.id, lock: "FOR UPDATE"))

    reversed? =
      Repo.exists?(
        from(a in BillingAdjustment,
          where:
            a.transaction_id == ^txn.id and a.action == "chargeback_reverse" and
              a.status in ["approved", "reversed"]
        )
      )

    cond do
      not is_nil(adj.restored_at) ->
        {:ok, adj}

      not reversed? ->
        {:error, {:validation, %{"adjustment" => ["has no reversal on record"]}}}

      adj.credits_reversed_micros <= 0 ->
        {:error, {:validation, %{"adjustment" => ["took no credits"]}}}

      true ->
        give_back(txn, adj, admin_id)
    end
  end

  def restore_chargeback(_adj, _admin_id),
    do: {:error, {:validation, %{"adjustment" => ["is not a chargeback"]}}}

  defp give_back(txn, adj, admin_id) do
    balance = Ledger.lock(txn.account_id, txn.mode)
    original = granted_lot(txn.provider, txn)
    credits = adj.credits_reversed_micros

    attrs = %{
      source: "billing:" <> txn.provider,
      external_id: adj.external_id,
      admin_id: admin_id,
      note: "chargeback reversed: credits given back after review",
      lot: %{
        origin: "compensation",
        expires_at: original && original.expires_at,
        source_type: @restore_source,
        source_id: adj.id
      }
    }

    with {:ok, _entry, balance} <- Ledger.post(balance, "chargeback_reversal", credits, attrs),
         {:ok, _balance} <- Ledger.expire_due(balance) do
      txn
      |> BillingTransaction.changeset(%{
        credits_reversed_micros: txn.credits_reversed_micros - credits
      })
      |> Repo.update!()

      adj
      |> Ecto.Changeset.change(
        credits_restored_micros: credits,
        restored_at: StabileoRepo.Clock.utc_now(),
        restored_by_id: admin_id
      )
      |> Repo.update()
    end
  end

  defp take(_balance, _provider, _txn, _adj, 0), do: {:ok, 0}

  defp take(balance, provider, txn, adj, wanted) do
    case Ledger.scheduled_by_external(balance.mode, "billing:" <> provider, txn.external_id) do
      %{} = waiting ->
        {:ok, Ledger.reduce_scheduled(waiting, wanted, "refunded before its start")}

      nil ->
        lot = granted_lot(provider, txn)
        taken = reach(wanted, lot, txn.mode)
        kind = if adj.action == "chargeback", do: "chargeback", else: "refund"

        posted =
          if taken > 0,
            do:
              Ledger.post(balance, kind, -taken, %{
                source: "billing:" <> provider,
                external_id: adj.external_id,
                from_lot_id: lot && lot.id
              }),
            else: {:ok, nil, balance}

        with {:ok, _entry, _balance} <- posted, do: {:ok, taken}
    end
  end

  @doc "The lot a transaction's credits were put in: directly, or once its waiting grant started."
  def granted_lot(provider, %BillingTransaction{lot_id: lot_id} = txn) do
    (lot_id && Repo.get(AiCreditLot, lot_id)) ||
      Repo.one(
        from(l in AiCreditLot,
          join: e in assoc(l, :ledger_entry),
          where:
            e.source == ^("billing:" <> provider) and e.external_id == ^txn.external_id and
              e.mode == ^txn.mode and e.amount_micros > 0,
          order_by: [asc: e.inserted_at],
          limit: 1
        )
      )
  end

  defp reversal_credits(txn, adj) do
    left =
      max(
        0,
        txn.credits_granted_micros - txn.credits_reversed_micros - unrecovered(txn) -
          expired(txn)
      )

    key = if adj.action == "chargeback", do: "chargeback_credits", else: "refund_credits"

    whole? =
      adj.type == "full" or (txn.total > 0 and txn.refunded_amount + adj.amount >= txn.total)

    cond do
      CreditPolicy.get(key, txn.mode) == "all_granted" or whole? -> left
      txn.total > 0 -> min(left, div(txn.credits_granted_micros * adj.amount, txn.total))
      true -> 0
    end
  end

  defp unrecovered(%BillingTransaction{id: id}) do
    Repo.one(
      from(a in BillingAdjustment,
        where: a.transaction_id == ^id,
        select: coalesce(sum(a.credits_unrecovered_micros), 0)
      )
    )
    |> to_integer()
  end

  defp expired(%BillingTransaction{mode: mode} = txn) do
    lot = granted_lot(txn.provider, txn)

    if lot && CreditPolicy.get("refund_expired", mode) == "skip" do
      Repo.one(
        from(a in AiCreditAllocation,
          join: e in assoc(a, :ledger_entry),
          where: a.lot_id == ^lot.id and e.kind == "expiry",
          select: coalesce(sum(a.amount_micros), 0)
        )
      )
      |> then(&(-to_integer(&1)))
    else
      0
    end
  end

  defp to_integer(%Decimal{} = d), do: Decimal.to_integer(d)
  defp to_integer(n), do: n

  defp reach(credits, %AiCreditLot{remaining_micros: left}, mode) do
    if CreditPolicy.get("refund_reach", mode) == "lot_only", do: min(credits, left), else: credits
  end

  defp reach(credits, nil, mode) do
    if CreditPolicy.get("refund_reach", mode) == "lot_only", do: 0, else: credits
  end

  defp save!(row, attrs), do: row |> BillingTransaction.changeset(attrs) |> Repo.update!()

  defp newer?(nil, _kept), do: true
  defp newer?(_incoming, nil), do: true
  defp newer?(incoming, kept), do: DateTime.compare(incoming, kept) != :lt

  defp truncate(nil), do: nil
  defp truncate(%DateTime{} = at), do: DateTime.truncate(at, :second)

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)

  def transaction_source, do: @transaction_source
end
