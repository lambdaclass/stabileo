defmodule StabileoBilling.Providers.Simulated do
  @moduledoc """
  A provider that moves no money, for development, demos and tests. It keeps its own records in
  Paddle Billing's shape (`billing_simulated_entities`) and sends Paddle-shaped notifications signed
  with its own secret through the same endpoint code, so everything after the signature check is
  the path Paddle takes. Its mode is always `test`: nothing it grants is ever spendable on the real
  AI provider.

  The outcome of a payment is chosen by the card number, as in Paddle's sandbox: 4242 4242 4242 4242
  and 4000 0038 0000 0446 succeed, 4000 0000 0000 0002 is declined, and 4000 0027 6000 3184 succeeds
  once and is declined on later charges. Notifications can be sent normally, twice, late, in reverse
  order, or not at all, to exercise what reconciliation and the event store are for.
  """

  @behaviour StabileoBilling.Provider

  import Ecto.Query

  alias StabileoBilling.Events
  alias StabileoBilling.Paddle.Signature
  alias StabileoRepo.Repo

  alias StabileoRepo.Schemas.{
    BillingPrice,
    BillingProviderPrice,
    BillingSimulatedDelivery,
    BillingSimulatedEntity
  }

  @cards %{
    "4242424242424242" => :success,
    "4000003800000446" => :success,
    "4000000000000002" => :declined,
    "4000002760003184" => :success_then_declined
  }
  @tax_percent %{"US" => 0, "AR" => 21, "ES" => 21, "BR" => 0, "MX" => 16, "GB" => 20, "DE" => 19}
  @fee_percent 5
  @fee_fixed 50

  def cards, do: @cards

  @impl true
  def name, do: "simulated"

  @impl true
  def mode, do: "test"

  @impl true
  def configured?, do: is_binary(secret())

  @impl true
  def client_config, do: %{provider: "simulated", environment: "simulated"}

  @impl true
  def create_customer(%{email: email, account_id: account_id}) do
    id = "ctm_sim_" <> compact(account_id)

    put("customer", id, %{
      "id" => id,
      "email" => email,
      "custom_data" => %{"account_id" => account_id},
      "created_at" => iso(now())
    })

    {:ok, id}
  end

  @impl true
  def create_checkout(%{
        customer_id: customer,
        price_id: external_price,
        order_id: order,
        account_id: account
      }) do
    with {:ok, price} <- local_price(external_price) do
      id = "txn_sim_" <> compact(order)

      txn = %{
        "id" => id,
        "status" => "ready",
        "origin" => "web",
        "customer_id" => customer,
        "subscription_id" => nil,
        "currency_code" => price.currency,
        "collection_mode" => "automatic",
        "custom_data" => %{"order_id" => order, "account_id" => account},
        "items" => [item(external_price, price)],
        "details" => %{"totals" => totals(price.unit_amount, price.currency, "US")},
        "payments" => [],
        "billing_period" => nil,
        "checkout" => %{"url" => checkout_url(id)},
        "created_at" => iso(now()),
        "updated_at" => iso(now())
      }

      put("transaction", id, txn)
      {:ok, %{external_id: id, url: checkout_url(id)}}
    end
  end

  @impl true
  def get_price(external_price) do
    with {:ok, price} <- local_price(external_price) do
      {:ok,
       item(external_price, price)["price"]
       |> Map.merge(%{
         "status" => "active",
         "product_id" => "pro_sim_" <> String.replace(price.product_id, "-", ""),
         "quantity" => %{"minimum" => 1, "maximum" => 1},
         "product" => %{"status" => "active"}
       })}
    end
  end

  @impl true
  def cancel_transaction(id) do
    with {:ok, txn} <- fetch("transaction", id),
         true <- txn["status"] in ["draft", "ready"] || {:error, :not_cancelable} do
      canceled = txn |> Map.put("status", "canceled") |> touch()
      put("transaction", id, canceled)
      {:ok, canceled}
    end
  end

  @impl true
  def get_transaction(id) do
    with {:ok, txn} <- fetch("transaction", id),
         do: {:ok, Map.put_new(txn, "address", %{"country_code" => "US"})}
  end

  @impl true
  def list_transactions(since, cursor), do: list_transactions(since, cursor, 30)

  def list_transactions(since, cursor, per_page) do
    after_id = cursor && String.replace_prefix(cursor, "after:", "")

    query =
      from(e in BillingSimulatedEntity,
        where: e.kind == "transaction" and e.updated_at >= ^since,
        order_by: [asc: e.external_id],
        limit: ^(per_page + 1),
        select: e.data
      )

    query = if after_id, do: where(query, [e], e.external_id > ^after_id), else: query
    rows = Repo.all(query)
    page = Enum.take(rows, per_page)
    more = length(rows) > per_page
    {:ok, %{items: page, has_more: more, next: if(more, do: "after:" <> List.last(page)["id"])}}
  end

  @impl true
  def get_subscription(id), do: fetch("subscription", id)

  @impl true
  def cancel_subscription(id, :next_billing_period) do
    with {:ok, sub} <- fetch("subscription", id),
         true <- sub["status"] in ["active", "trialing", "past_due"] || {:error, :not_active} do
      change =
        %{
          "action" => "cancel",
          "effective_at" => get_in(sub, ["current_billing_period", "ends_at"])
        }

      sub
      |> Map.put("scheduled_change", change)
      |> touch()
      |> save_and_emit("subscription", ["subscription.updated"], %{})
    end
  end

  def cancel_subscription(id, :immediately) do
    with {:ok, sub} <- fetch("subscription", id) do
      sub
      |> stopped("canceled", %{"canceled_at" => iso(now())})
      |> touch()
      |> save_and_emit("subscription", ["subscription.canceled"], %{})
    end
  end

  @impl true
  def remove_scheduled_change(id) do
    with {:ok, sub} <- fetch("subscription", id) do
      sub
      |> Map.put("scheduled_change", nil)
      |> touch()
      |> save_and_emit("subscription", ["subscription.updated"], %{})
    end
  end

  @impl true
  def change_subscription_price(id, external_price) do
    with {:ok, sub} <- fetch("subscription", id),
         {:ok, new_price} <- local_price(external_price),
         {:ok, old_price} <- local_price(get_in(sub, ["items", Access.at(0), "price", "id"])) do
      starts = parse(get_in(sub, ["current_billing_period", "starts_at"]))
      ends = parse(get_in(sub, ["current_billing_period", "ends_at"]))
      fraction = max(0.0, DateTime.diff(ends, now()) / max(1, DateTime.diff(ends, starts)))
      amount = max(0, trunc((new_price.unit_amount - old_price.unit_amount) * fraction))

      sub =
        sub
        |> Map.put("items", [item(external_price, new_price)])
        |> touch()

      put("subscription", id, sub)
      emit(["subscription.updated"], sub, %{})

      txn_id =
        "txn_sim_" <>
          compact(id) <> "_chg" <> Integer.to_string(System.unique_integer([:positive]))

      txn =
        new_charge(txn_id, sub, new_price, external_price, amount, "subscription_update", %{
          "starts_at" => iso(now()),
          "ends_at" => iso(ends)
        })

      put("transaction", txn_id, txn)
      emit(["transaction.paid", "transaction.completed"], txn, %{})
      {:ok, sub}
    end
  end

  @impl true
  def payment_method_transaction(id) do
    with {:ok, sub} <- fetch("subscription", id) do
      txn_id =
        "txn_sim_" <>
          compact(id) <> "_pm" <> Integer.to_string(System.unique_integer([:positive]))

      txn = %{
        "id" => txn_id,
        "status" => "ready",
        "origin" => "subscription_payment_method_change",
        "customer_id" => sub["customer_id"],
        "subscription_id" => id,
        "currency_code" => sub["currency_code"],
        "custom_data" => %{},
        "items" => sub["items"],
        "details" => %{"totals" => totals(0, sub["currency_code"], "US")},
        "payments" => [],
        "checkout" => %{"url" => checkout_url(txn_id)},
        "created_at" => iso(now()),
        "updated_at" => iso(now())
      }

      put("transaction", txn_id, txn)
      {:ok, %{external_id: txn_id, url: checkout_url(txn_id)}}
    end
  end

  @impl true
  def create_refund(%{transaction_id: txn_id, type: type, reason: reason} = request) do
    with {:ok, txn} <- fetch("transaction", txn_id),
         true <- txn["status"] == "completed" || {:error, :not_completed},
         :ok <- names_a_line(txn, type, request[:item_id]) do
      grand = amount(get_in(txn, ["details", "totals", "grand_total"]))
      tax = amount(get_in(txn, ["details", "totals", "tax"]))
      requested = if type == :full, do: grand, else: min(request.amount || 0, grand)
      refund_tax = if grand > 0, do: div(tax * requested, grand), else: 0
      adjustment("refund", Atom.to_string(type), txn, requested, refund_tax, reason, %{})
    end
  end

  defp names_a_line(_txn, :full, _item_id), do: :ok

  defp names_a_line(txn, :partial, item_id) do
    lines = get_in(txn, ["details", "line_items"]) || []
    if Enum.any?(lines, &(&1["id"] == item_id)), do: :ok, else: {:error, :invalid_item}
  end

  @impl true
  def portal_url(customer_id, _subscription_ids),
    do: {:ok, StabileoBilling.app_url() <> "/app?billing=account&customer=" <> customer_id}

  @impl true
  def invoice_url(transaction_id),
    do: {:ok, StabileoBilling.app_url() <> "/app?billing=history&receipt=" <> transaction_id}

  @impl true
  def create_product(%{key: key}), do: {:ok, "pro_sim_" <> key}

  @impl true
  def create_price(%{product_id: product}),
    do:
      {:ok, "pri_sim_" <> product <> "_" <> Integer.to_string(System.unique_integer([:positive]))}

  @impl true
  def parse_event(raw_body, headers) do
    with :ok <- Signature.verify(raw_body, headers, secret(), 5),
         {:ok, decoded} <- Jason.decode(raw_body),
         {:ok, event} <- StabileoBilling.Paddle.Payload.event(decoded) do
      {:ok, event}
    else
      {:error, :invalid_signature} -> {:error, :invalid_signature}
      _ -> {:error, :invalid_payload}
    end
  end

  @doc """
  Pays (or declines) a simulated checkout with a test card. `country` sets the simulated tax;
  `delivery` how the notifications travel (`normal`, `duplicate`, `delayed`, `reversed`, `dropped`).
  """
  def complete_checkout(txn_id, card, opts \\ %{}) do
    with {:ok, txn} <- fetch("transaction", txn_id),
         true <- txn["status"] in ["ready", "billed", "past_due"] || {:error, :already_completed},
         {:ok, outcome} <- Map.fetch(@cards, normalize_card(card)) |> ok_or(:unknown_card) do
      case outcome do
        :declined -> decline(txn, opts)
        _ -> pay(txn, outcome, opts)
      end
    end
  end

  defp pay(txn, outcome, opts) do
    country = opts["country"] || "US"
    [first | _] = txn["items"]
    {:ok, price} = local_price(first["price"]["id"])
    totals = totals(price.unit_amount, price.currency, country)

    txn =
      txn
      |> Map.merge(%{
        "status" => "completed",
        "details" => %{"totals" => totals, "payout_totals" => totals},
        "payments" => [%{"status" => "captured", "method_details" => %{"type" => "card"}}],
        "billed_at" => iso(now()),
        "invoice_number" => "SIM-" <> String.slice(txn["id"], -8, 8),
        "address" => %{"country_code" => country}
      })
      |> touch()

    if BillingPrice.recurring?(price) and txn["origin"] == "web" do
      start_subscription(txn, price, outcome, opts)
    else
      put("transaction", txn["id"], txn)
      emit(["transaction.paid", "transaction.completed"], txn, opts)
      {:ok, txn}
    end
  end

  defp start_subscription(txn, price, outcome, opts) do
    sub_id = "sub_sim_" <> String.replace_prefix(txn["id"], "txn_sim_", "")
    starts = now()
    ends = add_interval(starts, price)

    sub = %{
      "id" => sub_id,
      "status" => "active",
      "customer_id" => txn["customer_id"],
      "currency_code" => txn["currency_code"],
      "items" => txn["items"],
      "custom_data" => txn["custom_data"],
      "current_billing_period" => %{"starts_at" => iso(starts), "ends_at" => iso(ends)},
      "next_billed_at" => iso(ends),
      "paused_at" => nil,
      "scheduled_change" => nil,
      "started_at" => iso(starts),
      "first_billed_at" => iso(starts),
      "canceled_at" => nil,
      "simulated_card" => Atom.to_string(outcome),
      "created_at" => iso(starts),
      "updated_at" => iso(starts)
    }

    txn =
      Map.merge(txn, %{
        "subscription_id" => sub_id,
        "billing_period" => %{"starts_at" => iso(starts), "ends_at" => iso(ends)}
      })

    put("subscription", sub_id, sub)
    put("transaction", txn["id"], txn)

    deliver_all(
      [
        {"subscription.created", sub},
        {"subscription.activated", sub},
        {"transaction.paid", txn},
        {"transaction.completed", txn}
      ],
      opts
    )

    {:ok, txn}
  end

  defp decline(txn, opts) do
    txn =
      txn
      |> Map.put(
        "payments",
        (txn["payments"] || []) ++ [%{"status" => "error", "error_code" => "declined"}]
      )
      |> touch()

    put("transaction", txn["id"], txn)
    emit(["transaction.payment_failed"], txn, opts)
    {:ok, txn}
  end

  @doc """
  Bills the next period as Paddle does when its time comes: the new period runs from the current
  one's end, and the calling process's clock (`StabileoRepo.Clock`) moves to that end first, so a
  test or the demo sees the renewal at the moment it happens. A server request has no clock of its
  own: there the new period's credits wait for their start. A subscription set to cancel at the
  period's end is cancelled at that end instead; a card that declines leaves it `past_due` in the
  new period, unpaid.
  """
  def renew(sub_id, opts \\ %{}) do
    with {:ok, sub} <- fetch("subscription", sub_id),
         true <- sub["status"] in ["active", "past_due"] || {:error, :not_active} do
      advance_to(get_in(sub, ["current_billing_period", "ends_at"]), opts)

      if match?(%{"action" => "cancel"}, sub["scheduled_change"]) do
        sub
        |> stopped("canceled", %{
          "canceled_at" => get_in(sub, ["current_billing_period", "ends_at"])
        })
        |> touch()
        |> save_and_emit("subscription", ["subscription.canceled"], opts)
      else
        bill_period(sub, opts)
      end
    end
  end

  defp advance_to(at, %{"stay" => true}), do: at

  defp advance_to(at, _opts) do
    case parse(at) do
      %DateTime{} = boundary ->
        if DateTime.compare(boundary, now()) == :gt, do: StabileoRepo.Clock.shift_to(boundary)

      nil ->
        :ok
    end
  end

  defp bill_period(sub, opts) do
    external_price = get_in(sub, ["items", Access.at(0), "price", "id"])
    {:ok, price} = local_price(external_price)
    starts = parse(get_in(sub, ["current_billing_period", "ends_at"])) || now()
    ends = add_interval(starts, price)
    period = %{"starts_at" => iso(starts), "ends_at" => iso(ends)}
    n = Integer.to_string(System.unique_integer([:positive]))
    txn_id = "txn_sim_" <> compact(sub["id"]) <> "_r" <> n
    declines? = opts["outcome"] == "declined" or sub["simulated_card"] == "success_then_declined"

    txn =
      new_charge(
        txn_id,
        sub,
        price,
        external_price,
        price.unit_amount,
        "subscription_recurring",
        period
      )

    if declines? do
      txn =
        Map.merge(txn, %{
          "status" => "past_due",
          "payments" => [%{"status" => "error", "error_code" => "declined"}]
        })

      sub =
        sub
        |> Map.merge(%{
          "status" => "past_due",
          "current_billing_period" => period,
          "next_billed_at" => period["ends_at"]
        })
        |> touch()

      put("transaction", txn_id, txn)
      put("subscription", sub["id"], sub)

      deliver_all(
        [
          {"transaction.payment_failed", txn},
          {"transaction.past_due", txn},
          {"subscription.past_due", sub}
        ],
        opts
      )

      {:ok, sub}
    else
      sub =
        sub
        |> Map.merge(%{
          "status" => "active",
          "current_billing_period" => period,
          "next_billed_at" => period["ends_at"]
        })
        |> touch()

      put("transaction", txn_id, txn)
      put("subscription", sub["id"], sub)

      deliver_all(
        [
          {opts["event"] || "subscription.updated", sub},
          {"transaction.paid", txn},
          {"transaction.completed", txn}
        ],
        opts
      )

      {:ok, sub}
    end
  end

  @doc "Pays a past-due renewal with a working card: the subscription is active again."
  def recover(sub_id, opts \\ %{}) do
    with {:ok, sub} <- fetch("subscription", sub_id),
         true <- sub["status"] == "past_due" || {:error, :not_past_due},
         %{} = txn <- latest_past_due(sub_id) || {:error, :no_past_due_transaction} do
      advance_to(txn["updated_at"], opts)

      txn =
        txn
        |> Map.merge(%{
          "status" => "completed",
          "payments" => (txn["payments"] || []) ++ [%{"status" => "captured"}],
          "billed_at" => iso(now())
        })
        |> touch()

      sub =
        sub
        |> Map.merge(%{
          "status" => "active",
          "current_billing_period" => txn["billing_period"],
          "simulated_card" => "success"
        })
        |> touch()

      put("transaction", txn["id"], txn)
      put("subscription", sub_id, sub)

      deliver_all(
        [
          {"subscription.updated", sub},
          {"transaction.paid", txn},
          {"transaction.completed", txn}
        ],
        opts
      )

      {:ok, sub}
    end
  end

  defp latest_past_due(sub_id) do
    Repo.one(
      from(e in BillingSimulatedEntity,
        where:
          e.kind == "transaction" and fragment("?->>'subscription_id' = ?", e.data, ^sub_id) and
            fragment("?->>'status' = 'past_due'", e.data),
        order_by: [desc: e.updated_at],
        limit: 1,
        select: e.data
      )
    )
  end

  @doc "The card's bank disputes a payment: a chargeback for the whole amount."
  def chargeback(txn_id, opts \\ %{}) do
    with {:ok, txn} <- fetch("transaction", txn_id) do
      totals = get_in(txn, ["details", "totals"])

      adjustment(
        "chargeback",
        "full",
        txn,
        amount(totals["grand_total"]),
        amount(totals["tax"]),
        "chargeback",
        opts
      )
    end
  end

  def chargeback_reverse(txn_id, opts \\ %{}) do
    with {:ok, txn} <- fetch("transaction", txn_id) do
      totals = get_in(txn, ["details", "totals"])

      adjustment(
        "chargeback_reverse",
        "full",
        txn,
        amount(totals["grand_total"]),
        amount(totals["tax"]),
        "chargeback won",
        opts
      )
    end
  end

  defp adjustment(action, type, txn, total, tax, reason, opts) do
    id =
      "adj_sim_" <>
        compact(txn["id"]) <> "_" <> Integer.to_string(System.unique_integer([:positive]))

    pending? = action == "refund"

    adj = %{
      "id" => id,
      "action" => action,
      "type" => type,
      "status" => if(pending?, do: "pending_approval", else: "approved"),
      "transaction_id" => txn["id"],
      "subscription_id" => txn["subscription_id"],
      "customer_id" => txn["customer_id"],
      "currency_code" => txn["currency_code"],
      "reason" => reason,
      "items" => [
        %{
          "id" => "adjitm_sim_" <> hash(id),
          "item_id" => line_item_id(txn["id"], 0),
          "type" => type,
          "amount" => Integer.to_string(total),
          "proration" => nil,
          "totals" => %{
            "subtotal" => Integer.to_string(total - tax),
            "tax" => Integer.to_string(tax),
            "total" => Integer.to_string(total)
          }
        }
      ],
      "totals" => %{
        "subtotal" => Integer.to_string(total - tax),
        "tax" => Integer.to_string(tax),
        "total" => Integer.to_string(total),
        "fee" => "0",
        "earnings" => Integer.to_string(total - tax),
        "retained_fee" => "0",
        "currency_code" => txn["currency_code"]
      },
      "credit_applied_to_balance" => nil,
      "tax_rates_used" => nil,
      "created_at" => iso(now()),
      "updated_at" => iso(now())
    }

    put("adjustment", id, adj)

    if pending? do
      approved = adj |> Map.put("status", "approved") |> touch()
      put("adjustment", id, approved)
      deliver_all([{"adjustment.created", adj}, {"adjustment.updated", approved}], opts)
      {:ok, approved}
    else
      deliver_all([{"adjustment.created", adj}], opts)
      {:ok, adj}
    end
  end

  @doc "Sends the notifications held back as late, oldest first. Answers how many went."
  def flush_delayed do
    rows =
      Repo.all(
        from(d in BillingSimulatedDelivery,
          where: is_nil(d.delivered_at),
          order_by: [asc: d.deliver_after, asc: d.inserted_at]
        )
      )

    Enum.each(rows, fn row ->
      send_raw(row.raw_body)
      row |> Ecto.Changeset.change(delivered_at: StabileoRepo.Clock.utc_now()) |> Repo.update!()
    end)

    {:ok, length(rows)}
  end

  def entity(kind, id), do: fetch(kind, id)

  defp new_charge(id, sub, price, external_price, amount, origin, period) do
    totals = totals(amount, price.currency, "US")

    %{
      "id" => id,
      "status" => "completed",
      "origin" => origin,
      "customer_id" => sub["customer_id"],
      "subscription_id" => sub["id"],
      "currency_code" => price.currency,
      "custom_data" => nil,
      "items" => [item(external_price, price)],
      "details" => %{"totals" => totals, "payout_totals" => totals},
      "payments" => [%{"status" => "captured"}],
      "billing_period" => period,
      "billed_at" => iso(now()),
      "invoice_number" => "SIM-" <> String.slice(id, -8, 8),
      "address" => %{"country_code" => "US"},
      "created_at" => iso(now()),
      "updated_at" => iso(now())
    }
  end

  defp item(external_price, price) do
    %{
      "quantity" => 1,
      "proration" => nil,
      "price" => %{
        "id" => external_price,
        "product_id" => "pro_sim_" <> compact(price.product_id),
        "unit_price" => %{
          "amount" => Integer.to_string(price.unit_amount),
          "currency_code" => price.currency
        },
        "billing_cycle" =>
          if(price.interval,
            do: %{"interval" => price.interval, "frequency" => price.interval_count}
          )
      }
    }
  end

  @doc false
  def totals(subtotal, currency, country) do
    tax = div(subtotal * Map.get(@tax_percent, country, 0), 100)
    total = subtotal + tax
    fee = if total > 0, do: div(total * @fee_percent, 100) + @fee_fixed, else: 0
    earnings = total - tax - fee

    %{
      "subtotal" => Integer.to_string(subtotal),
      "discount" => "0",
      "tax" => Integer.to_string(tax),
      "total" => Integer.to_string(total),
      "grand_total" => Integer.to_string(total),
      "fee" => Integer.to_string(fee),
      "earnings" => Integer.to_string(earnings),
      "currency_code" => currency
    }
  end

  defp save_and_emit(entity, kind, types, opts) do
    put(kind, entity["id"], entity)
    emit(types, entity, opts)
    {:ok, entity}
  end

  defp emit(types, entity, opts), do: deliver_all(Enum.map(types, &{&1, entity}), opts)

  defp deliver_all(pairs, opts) do
    bodies = Enum.map(pairs, fn {type, data} -> encode(type, data) end)

    case opts["delivery"] || "normal" do
      "normal" -> Enum.each(bodies, &send_raw/1)
      "duplicate" -> Enum.each(bodies, fn body -> Enum.each([body, body], &send_raw/1) end)
      "reversed" -> bodies |> Enum.reverse() |> Enum.each(&send_raw/1)
      "delayed" -> Enum.each(bodies, &hold/1)
      "dropped" -> :ok
    end
  end

  defp encode(type, data) do
    occurred = data["updated_at"] || iso(now())

    data = Map.drop(data, ["address", "simulated_card"])
    data = if String.starts_with?(type, "transaction."), do: with_line_items(data), else: data

    id = "evt_sim_" <> sortable() <> hash("#{type}|#{data["id"]}|#{occurred}|#{data["status"]}")

    event = %{
      "event_id" => id,
      "event_type" => type,
      "occurred_at" => occurred,
      "notification_id" => "ntf_sim_" <> hash("#{type}|#{data["id"]}|#{occurred}"),
      "data" => data
    }

    put("event", id, event)
    Jason.encode!(event)
  end

  defp sortable do
    System.os_time(:microsecond)
    |> Integer.to_string()
    |> String.pad_leading(17, "0")
    |> Kernel.<>("_")
  end

  defp send_raw(raw) do
    ts = System.system_time(:second)

    {:ok, _} =
      Events.deliver("simulated", raw, [
        {"paddle-signature", Signature.header(secret(), ts, raw)}
      ])

    true
  end

  defp hold(raw) do
    %{"event_id" => id} = Jason.decode!(raw)

    %BillingSimulatedDelivery{}
    |> BillingSimulatedDelivery.changeset(%{
      raw_body: raw,
      event_id: id,
      deliver_after: StabileoRepo.Clock.utc_now()
    })
    |> Repo.insert!()
  end

  defp local_price(external_price) when is_binary(external_price) do
    case Repo.one(
           from(pp in BillingProviderPrice,
             join: p in assoc(pp, :price),
             where: pp.provider == "simulated" and pp.external_price_id == ^external_price,
             select: p
           )
         ) do
      nil -> {:error, :unknown_price}
      price -> {:ok, price}
    end
  end

  defp local_price(_), do: {:error, :unknown_price}

  defp put("transaction", id, data), do: put_entity("transaction", id, with_line_items(data))
  defp put(kind, id, data), do: put_entity(kind, id, data)

  defp with_line_items(%{"items" => items} = txn) when is_list(items) do
    lines =
      items
      |> Enum.with_index()
      |> Enum.map(fn {item, n} ->
        %{
          "id" => line_item_id(txn["id"], n),
          "price_id" => get_in(item, ["price", "id"]),
          "quantity" => item["quantity"],
          "proration" => item["proration"],
          "totals" =>
            Map.take(get_in(txn, ["details", "totals"]) || %{}, [
              "subtotal",
              "tax",
              "total",
              "discount"
            ])
        }
      end)

    put_in(txn, [Access.key("details", %{}), "line_items"], lines)
  end

  defp with_line_items(txn), do: txn

  defp line_item_id(txn_id, n), do: "txnitm_sim_" <> hash("#{txn_id}|#{n}")

  defp stopped(sub, status, extra) do
    sub
    |> Map.merge(%{
      "status" => status,
      "current_billing_period" => nil,
      "next_billed_at" => nil,
      "scheduled_change" => nil
    })
    |> Map.merge(extra)
  end

  @doc "Pauses a subscription now, as Paddle does: no billing period while paused."
  def pause(sub_id, opts \\ %{}) do
    with {:ok, sub} <- fetch("subscription", sub_id),
         true <- sub["status"] in ["active", "past_due"] || {:error, :not_active} do
      sub
      |> stopped("paused", %{"paused_at" => iso(now())})
      |> touch()
      |> save_and_emit("subscription", ["subscription.paused"], opts)
    end
  end

  @doc "Resumes a paused subscription on a new billing period, billed now or at `starts_at`."
  def resume(sub_id, opts \\ %{}) do
    with {:ok, sub} <- fetch("subscription", sub_id),
         true <- sub["status"] == "paused" || {:error, :not_paused} do
      starts = parse(opts["starts_at"]) || now()
      advance_to(iso(starts), opts)

      bill_period(
        %{
          sub
          | "current_billing_period" => %{"ends_at" => iso(starts)},
            "status" => "active",
            "paused_at" => nil
        },
        Map.put(opts, "event", "subscription.resumed")
      )
    end
  end

  @impl true
  def list_events(after_id, per_page) do
    query =
      from(e in BillingSimulatedEntity,
        where: e.kind == "event",
        order_by: [asc: e.external_id],
        limit: ^(per_page + 1),
        select: e.data
      )

    query = if after_id, do: where(query, [e], e.external_id > ^after_id), else: query
    rows = Repo.all(query)
    {:ok, %{events: Enum.take(rows, per_page), has_more: length(rows) > per_page}}
  end

  defp put_entity(kind, id, data) do
    %BillingSimulatedEntity{}
    |> BillingSimulatedEntity.changeset(%{kind: kind, external_id: id, data: data})
    |> Repo.insert!(
      on_conflict: [set: [data: data, updated_at: StabileoRepo.Clock.utc_now()]],
      conflict_target: [:kind, :external_id]
    )
  end

  defp fetch(kind, id) when is_binary(id) do
    case Repo.get_by(BillingSimulatedEntity, kind: kind, external_id: id) do
      nil -> {:error, {:http_error, 404, %{"error" => %{"code" => "not_found"}}}}
      entity -> {:ok, entity.data}
    end
  end

  defp fetch(_kind, _id), do: {:error, :not_found}

  defp touch(entity), do: Map.put(entity, "updated_at", iso(now()))

  defp add_interval(from, %{interval: "year", interval_count: n}),
    do: DateTime.add(from, 365 * n * 86_400)

  defp add_interval(from, %{interval_count: n}), do: DateTime.add(from, 30 * n * 86_400)

  defp checkout_url(id), do: StabileoBilling.app_url() <> "/app?billing=checkout&txn=" <> id

  defp normalize_card(card) when is_binary(card), do: String.replace(card, ~r/\D/, "")
  defp normalize_card(_card), do: ""

  defp ok_or({:ok, v}, _reason), do: {:ok, v}
  defp ok_or(:error, reason), do: {:error, reason}

  defp amount(nil), do: 0
  defp amount(value) when is_binary(value), do: String.to_integer(value)
  defp amount(value) when is_integer(value), do: value

  defp compact(id), do: id |> String.replace("-", "") |> String.slice(0, 24)

  defp hash(value),
    do: :crypto.hash(:sha256, value) |> Base.encode16(case: :lower) |> String.slice(0, 26)

  defp parse(value), do: StabileoBilling.Paddle.Payload.datetime(value)
  defp now, do: StabileoRepo.Clock.utc_now()
  defp iso(at), do: DateTime.to_iso8601(at)

  defp secret,
    do: StabileoBilling.presence((StabileoBilling.settings()[:simulated] || [])[:webhook_secret])
end
