defmodule StabileoBilling.PaddleBuilder do
  @moduledoc """
  Paddle Billing entities and signed notifications for tests, shaped as developer.paddle.com's
  examples: a webhook transaction carries `address_id` but no `address`, `custom_data` may be null,
  and a canceled or paused subscription has no `current_billing_period`.
  """

  alias StabileoBilling.Events
  alias StabileoBilling.Paddle.Signature
  alias StabileoRepo.Repo

  alias StabileoRepo.Schemas.{
    BillingCustomer,
    BillingOrder,
    BillingPrice,
    BillingProduct,
    BillingProviderPrice
  }

  @secret "pdl_ntfset_test_secret"

  def secret, do: @secret

  def iso(%DateTime{} = at), do: DateTime.to_iso8601(at)

  @doc "One moment per test: the same period built twice is the same to the second, as Paddle sends it."
  def days(n), do: DateTime.add(moment(), n * 86_400)

  defp moment do
    Process.get(:paddle_moment) ||
      tap(DateTime.truncate(DateTime.utc_now(), :second), &Process.put(:paddle_moment, &1))
  end

  def link_price(%BillingPrice{} = price, external) do
    Repo.insert!(%BillingProviderPrice{
      price_id: price.id,
      provider: "paddle",
      mode: "test",
      external_product_id: "pro_" <> external,
      external_price_id: external
    })

    price
  end

  @doc "A second plan, dearer than Pro, for plan changes."
  def studio_plan do
    product =
      Repo.insert!(%BillingProduct{
        key: "studio",
        kind: "plan",
        name: "Studio",
        position: 5,
        entitlements: %{"ai_service" => true}
      })

    Repo.insert!(%BillingPrice{
      product_id: product.id,
      version: 1,
      currency: "USD",
      unit_amount: 5_000,
      interval: "month",
      interval_count: 1,
      credits: 3_000,
      credit_expiry: "period_end"
    })
    |> Repo.preload(:product)
  end

  def customer(account, id) do
    Repo.insert!(%BillingCustomer{
      account_id: account.id,
      provider: "paddle",
      mode: "test",
      external_id: id
    })
  end

  def order(account, price, kind \\ "subscription") do
    Repo.insert!(%BillingOrder{
      account_id: account.id,
      price_id: price.id,
      provider: "paddle",
      mode: "test",
      kind: kind,
      status: "open"
    })
  end

  def item(external, %BillingPrice{} = price, attrs \\ %{}) do
    Map.merge(
      %{
        "price" => %{
          "id" => external,
          "product_id" => "pro_" <> external,
          "unit_price" => %{
            "amount" => Integer.to_string(price.unit_amount),
            "currency_code" => price.currency
          },
          "billing_cycle" =>
            if(price.interval, do: %{"interval" => price.interval, "frequency" => 1})
        },
        "quantity" => 1,
        "proration" => nil
      },
      attrs
    )
  end

  @doc "A completed transaction. `opts`: `:id`, `:customer`, `:sub`, `:origin`, `:items`, `:period`, `:order`, `:total`, `:updated_at`."
  def txn(opts) do
    items = Keyword.fetch!(opts, :items)

    total =
      Keyword.get(
        opts,
        :total,
        items |> Enum.map(&String.to_integer(&1["price"]["unit_price"]["amount"])) |> Enum.sum()
      )

    updated = Keyword.get(opts, :updated_at, DateTime.utc_now())

    %{
      "id" => Keyword.fetch!(opts, :id),
      "status" => Keyword.get(opts, :status, "completed"),
      "customer_id" => Keyword.fetch!(opts, :customer),
      "address_id" => "add_01h",
      "business_id" => nil,
      "subscription_id" => Keyword.get(opts, :sub),
      "origin" => Keyword.get(opts, :origin, "web"),
      "currency_code" => "USD",
      "collection_mode" => "automatic",
      "discount_id" => nil,
      "invoice_id" => nil,
      "billing_period" => period(Keyword.get(opts, :period)),
      "custom_data" =>
        if(order = Keyword.get(opts, :order),
          do: %{"order_id" => linked(order, Keyword.fetch!(opts, :id)).id}
        ),
      "items" => items,
      "details" => %{
        "totals" => %{
          "subtotal" => Integer.to_string(total),
          "discount" => "0",
          "tax" => "0",
          "total" => Integer.to_string(total),
          "credit" => "0",
          "balance" => "0",
          "grand_total" => Integer.to_string(total),
          "fee" => "0",
          "earnings" => Integer.to_string(total),
          "currency_code" => "USD"
        },
        "line_items" =>
          items
          |> Enum.with_index()
          |> Enum.map(fn {i, n} ->
            %{
              "id" => "txnitm_#{Keyword.fetch!(opts, :id)}_#{n}",
              "price_id" => i["price"]["id"],
              "quantity" => i["quantity"],
              "proration" => i["proration"]
            }
          end)
      },
      "payments" => [%{"status" => "captured", "error_code" => nil}],
      "invoice_number" => "325-" <> Keyword.fetch!(opts, :id),
      "billed_at" => iso(Keyword.get(opts, :billed_at, DateTime.utc_now())),
      "created_at" => iso(updated),
      "updated_at" => iso(updated)
    }
  end

  @doc "A subscription snapshot. `opts`: `:status`, `:period`, `:price`, `:updated_at`, `:canceled_at`, `:paused_at`, `:scheduled`."
  def sub(id, customer, opts) do
    status = Keyword.get(opts, :status, "active")

    period =
      if status in ["canceled", "paused"], do: nil, else: period(Keyword.get(opts, :period))

    %{
      "id" => id,
      "status" => status,
      "customer_id" => customer,
      "address_id" => "add_01h",
      "currency_code" => "USD",
      "collection_mode" => "automatic",
      "items" => [
        %{
          "price" => %{"id" => Keyword.fetch!(opts, :price)},
          "quantity" => 1,
          "status" => "active"
        }
      ],
      "current_billing_period" => period,
      "next_billed_at" => period && period["ends_at"],
      "paused_at" => if(at = Keyword.get(opts, :paused_at), do: iso(at)),
      "canceled_at" => if(at = Keyword.get(opts, :canceled_at), do: iso(at)),
      "scheduled_change" => Keyword.get(opts, :scheduled),
      "started_at" => iso(Keyword.get(opts, :started_at, days(-90))),
      "first_billed_at" => iso(Keyword.get(opts, :started_at, days(-90))),
      "custom_data" => nil,
      "updated_at" => iso(Keyword.get(opts, :updated_at, DateTime.utc_now()))
    }
  end

  def adjustment(id, txn_id, opts) do
    total = Keyword.fetch!(opts, :amount)

    %{
      "id" => id,
      "action" => Keyword.get(opts, :action, "refund"),
      "type" => Keyword.get(opts, :type, "partial"),
      "status" => Keyword.get(opts, :status, "approved"),
      "transaction_id" => txn_id,
      "subscription_id" => Keyword.get(opts, :sub),
      "customer_id" => Keyword.get(opts, :customer),
      "currency_code" => "USD",
      "reason" => "test",
      "credit_applied_to_balance" => nil,
      "items" => [],
      "totals" => %{
        "subtotal" => Integer.to_string(total),
        "tax" => "0",
        "total" => Integer.to_string(total),
        "fee" => "0",
        "earnings" => Integer.to_string(total),
        "retained_fee" => "0",
        "currency_code" => "USD"
      },
      "created_at" => iso(Keyword.get(opts, :at, DateTime.utc_now())),
      "updated_at" => iso(Keyword.get(opts, :at, DateTime.utc_now()))
    }
  end

  defp linked(%BillingOrder{external_id: nil} = order, txn_id) do
    order |> Ecto.Changeset.change(external_id: txn_id) |> Repo.update!()
  end

  defp linked(order, _txn_id), do: order

  defp period(nil), do: nil
  defp period({from, to}), do: %{"starts_at" => iso(from), "ends_at" => iso(to)}

  def notify(type, data, id \\ nil) do
    raw =
      Jason.encode!(%{
        "event_id" => id || "evt_" <> Integer.to_string(System.unique_integer([:positive])),
        "event_type" => type,
        "occurred_at" => iso(DateTime.utc_now()),
        "notification_id" => "ntf_" <> Integer.to_string(System.unique_integer([:positive])),
        "data" => data
      })

    header = Signature.header(@secret, System.system_time(:second), raw)
    Events.deliver("paddle", raw, [{"paddle-signature", header}])
  end
end
