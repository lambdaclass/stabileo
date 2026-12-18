defmodule StabileoBilling.Paddle.Payload do
  @moduledoc """
  Reads Paddle Billing entities into the plain maps billing works with. Paddle sends amounts as
  strings in the currency's minor unit; anything missing or unreadable is nil, never a guess.
  """

  def transaction(%{"id" => id} = t) when is_binary(id) do
    details = Map.get(t, "details") || %{}
    period = Map.get(t, "billing_period") || %{}

    {:ok,
     %{
       external_id: id,
       status: t["status"],
       origin: t["origin"],
       customer_id: t["customer_id"],
       subscription_id: t["subscription_id"],
       items: items(t),
       period_start: datetime(period["starts_at"]),
       period_end: datetime(period["ends_at"]),
       billed_at: datetime(t["billed_at"]),
       updated_at: datetime(t["updated_at"]),
       invoice_number: t["invoice_number"],
       country: country(t),
       custom_data: Map.get(t, "custom_data") || %{},
       discount_id: t["discount_id"],
       payment_failed?: payment_failed?(t["payments"])
     }
     |> Map.merge(totals(Map.get(details, "totals") || %{}, t["currency_code"]))
     |> Map.merge(payout(Map.get(details, "payout_totals") || %{}))}
  end

  def transaction(_t), do: {:error, :invalid_payload}

  defp totals(totals, currency) do
    %{
      currency: upcase(currency || totals["currency_code"]),
      subtotal: amount(totals["subtotal"]),
      discount: amount(totals["discount"]),
      tax: amount(totals["tax"]),
      total: amount(totals["grand_total"] || totals["total"]),
      fee: amount(totals["fee"]),
      earnings: amount(totals["earnings"])
    }
  end

  defp payout(payout) do
    %{
      payout_currency: upcase(payout["currency_code"]),
      payout_total: amount(payout["grand_total"] || payout["total"]),
      payout_fee: amount(payout["fee"]),
      payout_earnings: amount(payout["earnings"])
    }
  end

  defp items(t) do
    lines = get_in(t, ["details", "line_items"]) || []
    Enum.map(Map.get(t, "items") || [], &item(&1, lines))
  end

  defp item(item, lines) do
    price = item["price"] || %{}
    unit = price["unit_price"] || %{}
    price_id = price["id"] || item["price_id"]

    %{
      price_id: price_id,
      item_id: Enum.find_value(lines, &(&1["price_id"] == price_id && &1["id"])),
      quantity: item["quantity"],
      prorated?: is_map(item["proration"]),
      unit_amount: amount(unit["amount"]),
      unit_currency: upcase(unit["currency_code"])
    }
  end

  @doc "The id Paddle gives a transaction's line for `price_id`, which a partial refund names."
  def line_item_id(t, price_id) do
    t |> items() |> Enum.find_value(&(&1.price_id == price_id && &1.item_id))
  end

  def subscription(%{"id" => id} = s) when is_binary(id) do
    period = s["current_billing_period"] || %{}
    scheduled = s["scheduled_change"]
    price_ids = Enum.map(s["items"] || [], &(get_in(&1, ["price", "id"]) || &1["price_id"]))

    {:ok,
     %{
       external_id: id,
       status: s["status"],
       customer_id: s["customer_id"],
       price_ids: Enum.reject(price_ids, &is_nil/1),
       paused_at: datetime(s["paused_at"]),
       period_start: datetime(period["starts_at"]),
       period_end: datetime(period["ends_at"]),
       scheduled_change: scheduled(scheduled),
       cancel_at_period_end: match?(%{"action" => "cancel"}, scheduled),
       started_at: datetime(s["started_at"] || s["first_billed_at"]),
       canceled_at: datetime(s["canceled_at"]),
       updated_at: datetime(s["updated_at"]),
       custom_data: s["custom_data"] || %{}
     }}
  end

  def subscription(_s), do: {:error, :invalid_payload}

  def adjustment(%{"id" => id} = a) when is_binary(id) do
    totals = a["totals"] || %{}

    {:ok,
     %{
       external_id: id,
       action: a["action"],
       type: a["type"] || "partial",
       status: a["status"],
       transaction_id: a["transaction_id"],
       subscription_id: a["subscription_id"],
       customer_id: a["customer_id"],
       currency: upcase(a["currency_code"] || totals["currency_code"]),
       amount: amount(totals["total"]) || 0,
       tax: amount(totals["tax"]) || 0,
       reason: a["reason"],
       updated_at: datetime(a["updated_at"] || a["created_at"])
     }}
  end

  def adjustment(_a), do: {:error, :invalid_payload}

  def event(%{"event_id" => id, "event_type" => type, "data" => %{} = data} = event)
      when is_binary(id) and is_binary(type) do
    {:ok, %{id: id, type: type, occurred_at: datetime(event["occurred_at"]), data: data}}
  end

  def event(_event), do: {:error, :invalid_payload}

  defp scheduled(%{"action" => action} = change),
    do: %{"action" => action, "effective_at" => change["effective_at"]}

  defp scheduled(_change), do: nil

  defp payment_failed?(payments) when is_list(payments),
    do: Enum.any?(payments, &(&1["status"] in ["error", "action_required"]))

  defp payment_failed?(_payments), do: false

  defp country(t) do
    case t["address"] do
      %{"country_code" => code} when is_binary(code) -> upcase(code)
      _ -> nil
    end
  end

  def amount(value) when is_integer(value), do: value

  def amount(value) when is_binary(value) do
    case Integer.parse(value) do
      {n, ""} -> n
      _ -> nil
    end
  end

  def amount(_value), do: nil

  def datetime(value) when is_binary(value) do
    case DateTime.from_iso8601(value) do
      {:ok, at, _offset} -> at
      _ -> nil
    end
  end

  def datetime(_value), do: nil

  defp upcase(value) when is_binary(value), do: String.upcase(value)
  defp upcase(_value), do: nil
end
