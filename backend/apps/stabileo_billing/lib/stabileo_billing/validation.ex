defmodule StabileoBilling.Validation do
  @moduledoc """
  What a provider transaction must look like before it is worth credits. The kind comes from the
  transaction's origin, never from guessing at its items:

  | Origin | Subscription | Kind | Items |
  |---|---|---|---|
  | `web`, `api` | yes | `subscription_first` | exactly one, a recurring plan version, quantity 1, its unit price and currency |
  | `web`, `api` | not yet, Stabileo's order is a subscription | `subscription_first` | as above; the subscription id is required once completed |
  | `web`, `api` | no | `credit_pack` | exactly one, a credit pack version, quantity 1, its unit price and currency |
  | `subscription_recurring` | yes | `subscription_renewal` | exactly one, a recurring plan version, quantity 1, its unit price and currency |
  | `subscription_update` | yes | `subscription_change` | the one plan version among them; with several, the subscription's own; amounts prorated |
  | `subscription_payment_method_change` | yes | `payment_method` | any; never worth credits |
  | anything else | | `other` | never worth credits; raised as `unexpected_transaction` |

  A first purchase or a pack must carry the order Stabileo opened for it, for that price, and be
  the very transaction that order opened at the provider. A
  subscription's transaction needs its billing period, of about the price's interval. A completed
  transaction missing a field that decides credits is `incomplete`: it is asked of the provider
  again, never guessed.

  Before a transaction is completed it grants nothing, and what it still lacks (a subscription id,
  a billing period) is expected: only a discrepancy that later data cannot resolve (an unknown
  price, a different amount or currency, another owner) is raised that early.
  """

  alias StabileoBilling.Catalog
  alias StabileoRepo.Schemas.{BillingPrice, BillingSubscription}

  @tolerance_s 3 * 86_400

  @type verdict ::
          {:ok, %{kind: String.t(), price: BillingPrice.t() | nil, item: map() | nil}}
          | {:issue, String.t(), map()}
          | {:incomplete, [atom()]}
          | {:not_ready, atom()}
          | {:pending, atom()}

  @doc "`subscription` is Stabileo's row for the transaction's subscription, or nil."
  def check(provider, mode, txn, owner, subscription) do
    kind = kind(txn, owner.order)

    provider
    |> verdict(mode, txn, owner, subscription, kind)
    |> provisional(txn)
  end

  defp verdict(provider, mode, txn, owner, subscription, kind) do
    with :ok <- complete(txn, kind),
         :ok <- subscription_known(kind, subscription, owner),
         {:ok, price, item} <- item(provider, mode, txn, kind, subscription),
         :ok <- order_matches(kind, owner.order, price),
         :ok <- same_transaction(kind, owner.order, txn),
         :ok <- period(kind, txn, price) do
      {:ok, %{kind: kind, price: price, item: item}}
    end
  end

  @doc "A transaction's kind, from its origin and, before Paddle names the subscription, from Stabileo's own order."
  def kind(txn, order \\ nil)

  def kind(%{origin: origin, subscription_id: sub}, _order)
      when origin in ["web", "api"] and is_binary(sub),
      do: "subscription_first"

  def kind(%{origin: origin}, %{kind: "subscription"}) when origin in ["web", "api"],
    do: "subscription_first"

  def kind(txn, _order), do: kind_by_origin(txn)

  defp kind_by_origin(%{origin: origin}) when origin in ["web", "api"], do: "credit_pack"
  defp kind_by_origin(%{origin: "subscription_recurring"}), do: "subscription_renewal"
  defp kind_by_origin(%{origin: "subscription_update"}), do: "subscription_change"
  defp kind_by_origin(%{origin: "subscription_payment_method_change"}), do: "payment_method"
  defp kind_by_origin(_txn), do: "other"

  @final_issues ~w(unexpected_transaction order_mismatch ambiguous_items period_mismatch)

  defp provisional(verdict, %{status: "completed"}), do: verdict
  defp provisional({:incomplete, _fields}, _txn), do: {:pending, :incomplete}
  defp provisional({:not_ready, why}, _txn), do: {:pending, why}

  defp provisional({:issue, code, _details}, _txn) when code in @final_issues,
    do: {:pending, :not_final}

  defp provisional(verdict, _txn), do: verdict

  defp complete(%{status: "completed"} = txn, kind)
       when kind not in ["payment_method", "other"] do
    missing =
      [
        customer_id: txn.customer_id,
        currency: txn.currency,
        total: txn.total,
        billed_at: txn.billed_at,
        items: if(txn.items == [], do: nil, else: txn.items)
      ]
      |> Kernel.++(
        if kind in ["credit_pack", "other"], do: [], else: [subscription_id: txn.subscription_id]
      )
      |> Enum.filter(fn {_field, value} -> is_nil(value) end)
      |> Enum.map(&elem(&1, 0))

    if missing == [], do: :ok, else: {:incomplete, missing}
  end

  defp complete(_txn, _kind), do: :ok

  defp subscription_known(kind, nil, _owner)
       when kind in ["subscription_renewal", "subscription_change"],
       do: {:not_ready, :subscription_unknown}

  defp subscription_known(kind, %BillingSubscription{account_id: account}, owner)
       when kind in ["subscription_renewal", "subscription_change"] and
              account != owner.account_id,
       do: {:issue, "owner_mismatch", %{subscription_account: account}}

  defp subscription_known(_kind, _subscription, _owner), do: :ok

  defp item(_provider, _mode, _txn, kind, _subscription) when kind == "payment_method",
    do: {:ok, nil, nil}

  defp item(_provider, _mode, txn, "other", _subscription),
    do: {:issue, "unexpected_transaction", %{origin: txn.origin}}

  defp item(provider, mode, txn, "subscription_change", subscription) do
    plans =
      for item <- txn.items,
          price = Catalog.by_external(provider, mode, item.price_id),
          price && price.product.kind == "plan",
          do: {price, item}

    chosen =
      case plans do
        [one] ->
          one

        several ->
          Enum.find(several, fn {_p, i} ->
            subscription && i.price_id == subscription.external_price_id
          end)
      end

    case chosen do
      {price, item} -> {:ok, price, item}
      nil -> {:issue, "ambiguous_items", %{prices: Enum.map(txn.items, & &1.price_id)}}
    end
  end

  defp item(provider, mode, %{items: [item]}, kind, _subscription) do
    wanted = if kind == "credit_pack", do: "credit_pack", else: "plan"

    case Catalog.by_external(provider, mode, item.price_id) do
      nil ->
        {:issue, "unknown_price", %{price_id: item.price_id}}

      %{product: %{kind: ^wanted}} = price ->
        exact(price, item)

      price ->
        {:issue, "unexpected_transaction",
         %{price_id: item.price_id, product: price.product.key, kind: kind}}
    end
  end

  defp item(_provider, _mode, txn, kind, _subscription),
    do: {:issue, "ambiguous_items", %{kind: kind, prices: Enum.map(txn.items, & &1.price_id)}}

  defp exact(price, item) do
    cond do
      is_nil(item.quantity) ->
        {:incomplete, [:quantity]}

      item.quantity != 1 ->
        {:issue, "amount_mismatch", %{quantity: item.quantity}}

      is_nil(item.unit_amount) or is_nil(item.unit_currency) ->
        {:incomplete, [:unit_price]}

      item.unit_currency != price.currency ->
        {:issue, "currency_mismatch", %{currency: item.unit_currency, expected: price.currency}}

      item.unit_amount != price.unit_amount ->
        {:issue, "amount_mismatch", %{amount: item.unit_amount, expected: price.unit_amount}}

      true ->
        {:ok, price, item}
    end
  end

  defp order_matches(kind, nil, _price) when kind in ["subscription_first", "credit_pack"],
    do: {:issue, "unexpected_transaction", %{reason: "no order of Stabileo's"}}

  defp order_matches(kind, order, price) when kind in ["subscription_first", "credit_pack"] do
    expected = if kind == "credit_pack", do: "credit_pack", else: "subscription"

    if order.price_id == price.id and order.kind == expected,
      do: :ok,
      else: {:issue, "order_mismatch", %{order_price: order.price_id, price: price.id}}
  end

  defp order_matches(_kind, _order, _price), do: :ok

  defp same_transaction(kind, %{external_id: id}, %{external_id: id})
       when kind in ["subscription_first", "credit_pack"] and is_binary(id),
       do: :ok

  defp same_transaction(kind, order, txn) when kind in ["subscription_first", "credit_pack"],
    do:
      {:issue, "order_mismatch",
       %{order_transaction: order.external_id, transaction: txn.external_id}}

  defp same_transaction(_kind, _order, _txn), do: :ok

  defp period(kind, txn, price) when kind in ["subscription_first", "subscription_renewal"] do
    cond do
      is_nil(txn.period_start) or is_nil(txn.period_end) ->
        {:incomplete, [:billing_period]}

      DateTime.compare(txn.period_end, txn.period_start) != :gt ->
        {:issue, "period_mismatch", %{reason: "ends before it starts"}}

      abs(DateTime.diff(txn.period_end, txn.period_start) - interval_s(price)) > @tolerance_s ->
        {:issue, "period_mismatch", %{seconds: DateTime.diff(txn.period_end, txn.period_start)}}

      true ->
        :ok
    end
  end

  defp period("subscription_change", txn, _price) do
    if txn.period_start && txn.period_end, do: :ok, else: {:incomplete, [:billing_period]}
  end

  defp period(_kind, _txn, _price), do: :ok

  defp interval_s(%{interval: "year", interval_count: n}), do: 365 * 86_400 * n
  defp interval_s(%{interval: "month", interval_count: n}), do: 30 * 86_400 * n
  defp interval_s(_price), do: 0
end
