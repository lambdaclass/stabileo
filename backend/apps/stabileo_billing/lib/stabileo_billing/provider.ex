defmodule StabileoBilling.Provider do
  @moduledoc """
  A payment provider, as the rest of billing sees it. Every entity goes in and out in Paddle
  Billing's shape (string keys, amounts as strings in the minor unit), which
  `StabileoBilling.Paddle.Payload` reads; the simulator answers in the same shape, so one reading
  path serves both. A provider with another shape (Mercado Pago, for one) translates at its edge.
  """

  @type entity :: map()
  @type event :: %{id: String.t(), type: String.t(), occurred_at: DateTime.t() | nil, data: map()}

  @callback name() :: String.t()
  @callback mode() :: String.t()
  @callback configured?() :: boolean()
  @callback client_config() :: map()
  @callback create_customer(%{email: String.t(), account_id: String.t()}) ::
              {:ok, String.t()} | {:error, term()}
  @callback create_checkout(%{
              customer_id: String.t(),
              price_id: String.t(),
              order_id: String.t(),
              account_id: String.t()
            }) :: {:ok, %{external_id: String.t(), url: String.t()}} | {:error, term()}
  @callback cancel_transaction(String.t()) :: {:ok, entity()} | {:error, term()}
  @callback get_transaction(String.t()) :: {:ok, entity()} | {:error, term()}
  @type page :: %{items: [entity()], has_more: boolean(), next: String.t() | nil}

  @callback list_transactions(since :: DateTime.t(), cursor :: String.t() | nil) ::
              {:ok, page()} | {:error, term()}
  @callback list_events(after_id :: String.t() | nil, per_page :: pos_integer()) ::
              {:ok, %{events: [map()], has_more: boolean()}} | {:error, term()}
  @callback get_subscription(String.t()) :: {:ok, entity()} | {:error, term()}
  @callback cancel_subscription(String.t(), :next_billing_period | :immediately) ::
              {:ok, entity()} | {:error, term()}
  @callback remove_scheduled_change(String.t()) :: {:ok, entity()} | {:error, term()}
  @callback change_subscription_price(String.t(), price_id :: String.t()) ::
              {:ok, entity()} | {:error, term()}
  @callback payment_method_transaction(String.t()) ::
              {:ok, %{external_id: String.t(), url: String.t()}} | {:error, term()}
  @callback create_refund(%{
              transaction_id: String.t(),
              type: :full | :partial,
              amount: non_neg_integer() | nil,
              item_id: String.t() | nil,
              reason: String.t()
            }) :: {:ok, entity()} | {:error, term()}
  @callback portal_url(customer_id :: String.t(), [String.t()]) ::
              {:ok, String.t()} | {:error, term()}
  @callback invoice_url(transaction_id :: String.t()) :: {:ok, String.t()} | {:error, term()}
  @doc "A price with its product under `product`."
  @callback get_price(String.t()) :: {:ok, entity()} | {:error, term()}
  @callback create_product(%{
              name: String.t(),
              description: String.t() | nil,
              key: String.t(),
              tax_category: String.t()
            }) :: {:ok, String.t()} | {:error, term()}
  @callback create_price(%{
              product_id: String.t(),
              description: String.t(),
              currency: String.t(),
              unit_amount: non_neg_integer(),
              interval: String.t() | nil,
              interval_count: pos_integer()
            }) :: {:ok, String.t()} | {:error, term()}
  @callback parse_event(raw_body :: binary(), headers :: [{String.t(), String.t()}]) ::
              {:ok, event()} | {:error, :invalid_signature | :invalid_payload}
end
