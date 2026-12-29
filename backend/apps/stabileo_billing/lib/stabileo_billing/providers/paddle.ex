defmodule StabileoBilling.Providers.Paddle do
  @moduledoc """
  Paddle Billing over its REST API (`Paddle-Version: 1`). The API key and the client-side token must
  both be of `PADDLE_ENVIRONMENT` (`pdl_sdbx_apikey_…` and `test_…`, or `pdl_live_apikey_…` and
  `live_…`), and `live` leaves the provider unconfigured while `StabileoBilling.live_allowed?/0` is
  false. Paddle gives the webhook secret no mark of its environment: one from the other leaves every
  notification refused. Notifications are verified with the destination's secret over the raw body, five
  seconds of clock difference allowed, as Paddle's own SDKs do.
  """

  @behaviour StabileoBilling.Provider

  alias StabileoBilling.Http
  alias StabileoBilling.Paddle.{Payload, Signature}

  @urls %{"sandbox" => "https://sandbox-api.paddle.com", "live" => "https://api.paddle.com"}
  @key_prefix %{"sandbox" => "pdl_sdbx_apikey_", "live" => "pdl_live_apikey_"}
  @token_prefix %{"sandbox" => "test_", "live" => "live_"}
  @tolerance_s 5

  @impl true
  def name, do: "paddle"

  @impl true
  def mode, do: if(environment() == "live", do: "live", else: "test")

  @impl true
  def configured? do
    env = environment()

    env in Map.keys(@urls) and (env == "sandbox" or StabileoBilling.live_allowed?()) and
      prefixed?(api_key(), @key_prefix[env]) and prefixed?(client_token(), @token_prefix[env]) and
      is_binary(webhook_secret())
  end

  @doc "Why the provider is not configured, for the admin site; nil when it is."
  def problem do
    env = environment()

    cond do
      env not in Map.keys(@urls) ->
        "PADDLE_ENVIRONMENT must be sandbox or live"

      env == "live" and not StabileoBilling.live_allowed?() ->
        "live is not enabled in this build"

      not prefixed?(api_key(), @key_prefix[env]) ->
        "PADDLE_API_KEY is missing or not a #{env} key"

      not prefixed?(client_token(), @token_prefix[env]) ->
        "PADDLE_CLIENT_TOKEN is missing or not a #{env} token"

      not is_binary(webhook_secret()) ->
        "PADDLE_WEBHOOK_SECRET is missing"

      true ->
        nil
    end
  end

  @impl true
  def client_config,
    do: %{provider: "paddle", environment: environment(), client_token: client_token()}

  @impl true
  def create_customer(%{email: email, account_id: account_id}) do
    case call(:post, "/customers", %{email: email, custom_data: %{account_id: account_id}}) do
      {:ok, %{"id" => id}} -> {:ok, id}
      {:error, {:http_error, 409, body}} -> existing_customer(body)
      error -> error
    end
  end

  defp existing_customer(body) do
    detail = get_in(body, ["error", "detail"]) || ""

    case Regex.run(~r/ctm_[a-z0-9]+/, detail) do
      [id] -> {:ok, id}
      _ -> {:error, :customer_conflict}
    end
  end

  @impl true
  def create_checkout(%{
        customer_id: customer,
        price_id: price,
        order_id: order,
        account_id: account
      }) do
    body = %{
      items: [%{price_id: price, quantity: 1}],
      customer_id: customer,
      collection_mode: "automatic",
      custom_data: %{order_id: order, account_id: account}
    }

    with {:ok, %{"id" => id} = txn} <- call(:post, "/transactions", body),
         url when is_binary(url) <- get_in(txn, ["checkout", "url"]) do
      {:ok, %{external_id: id, url: url}}
    else
      {:error, reason} -> {:error, reason}
      _ -> {:error, :no_checkout_url}
    end
  end

  @impl true
  def cancel_transaction(id),
    do: call(:patch, "/transactions/#{escape(id)}", %{status: "canceled"})

  @impl true
  def get_transaction(id), do: call(:get, "/transactions/#{escape(id)}?include=address")

  @impl true
  def list_transactions(since, nil) do
    query =
      URI.encode_query(%{
        "updated_at[GTE]" => DateTime.to_iso8601(since),
        "order_by" => "updated_at[ASC]",
        "per_page" => "30"
      })

    page("/transactions?" <> query)
  end

  def list_transactions(_since, next) when is_binary(next), do: page(next)

  @impl true
  def list_events(after_id, per_page) do
    query =
      %{"order_by" => "id[ASC]", "per_page" => Integer.to_string(min(per_page, 200))}
      |> then(&if(after_id, do: Map.put(&1, "after", after_id), else: &1))
      |> URI.encode_query()

    with {:ok, %{items: items, has_more: more}} <- page("/events?" <> query),
         do: {:ok, %{events: items, has_more: more}}
  end

  defp page(path) do
    case request(:get, String.replace_prefix(path, base_url(), ""), nil) do
      {:ok, %{"data" => data} = body} when is_list(data) ->
        pagination = get_in(body, ["meta", "pagination"]) || %{}
        more = pagination["has_more"] == true
        {:ok, %{items: data, has_more: more, next: if(more, do: pagination["next"])}}

      {:ok, _body} ->
        {:error, :invalid_response}

      error ->
        error
    end
  end

  @impl true
  def get_subscription(id), do: call(:get, "/subscriptions/#{escape(id)}")

  @impl true
  def cancel_subscription(id, effective) do
    call(:post, "/subscriptions/#{escape(id)}/cancel", %{
      effective_from: Atom.to_string(effective)
    })
  end

  @impl true
  def remove_scheduled_change(id),
    do: call(:patch, "/subscriptions/#{escape(id)}", %{scheduled_change: nil})

  @impl true
  def change_subscription_price(id, price_id) do
    call(:patch, "/subscriptions/#{escape(id)}", %{
      items: [%{price_id: price_id, quantity: 1}],
      proration_billing_mode: "prorated_immediately"
    })
  end

  @impl true
  def payment_method_transaction(id) do
    with {:ok, %{"id" => txn} = data} <-
           call(:get, "/subscriptions/#{escape(id)}/update-payment-method-transaction") do
      {:ok, %{external_id: txn, url: get_in(data, ["checkout", "url"])}}
    end
  end

  @impl true
  def create_refund(%{transaction_id: txn, type: :full, reason: reason}),
    do:
      call(:post, "/adjustments", %{
        action: "refund",
        type: "full",
        transaction_id: txn,
        reason: reason
      })

  def create_refund(%{
        transaction_id: txn,
        type: :partial,
        amount: amount,
        item_id: item,
        reason: reason
      }) do
    call(:post, "/adjustments", %{
      action: "refund",
      type: "partial",
      transaction_id: txn,
      reason: reason,
      items: [%{item_id: item, type: "partial", amount: Integer.to_string(amount)}]
    })
  end

  @impl true
  def portal_url(customer_id, subscription_ids) do
    with {:ok, data} <-
           call(:post, "/customers/#{escape(customer_id)}/portal-sessions", %{
             subscription_ids: subscription_ids
           }),
         url when is_binary(url) <- get_in(data, ["urls", "general", "overview"]) do
      {:ok, url}
    else
      {:error, reason} -> {:error, reason}
      _ -> {:error, :invalid_response}
    end
  end

  @impl true
  def invoice_url(transaction_id) do
    with {:ok, %{"url" => url}} <- call(:get, "/transactions/#{escape(transaction_id)}/invoice"),
         do: {:ok, url}
  end

  @impl true
  def get_price(id), do: call(:get, "/prices/#{escape(id)}?include=product")

  @impl true
  def create_product(%{
        name: name,
        description: description,
        key: key,
        tax_category: tax_category
      }) do
    body = %{
      name: name,
      description: description,
      tax_category: tax_category,
      custom_data: %{key: key}
    }

    with {:ok, %{"id" => id}} <- call(:post, "/products", body), do: {:ok, id}
  end

  @impl true
  def create_price(price) do
    body =
      %{
        product_id: price.product_id,
        description: price.description,
        unit_price: %{amount: Integer.to_string(price.unit_amount), currency_code: price.currency},
        quantity: %{minimum: 1, maximum: 1},
        tax_mode: StabileoBilling.PriceCheck.tax_mode()
      }
      |> then(fn body ->
        if price.interval,
          do:
            Map.put(body, :billing_cycle, %{
              interval: price.interval,
              frequency: price.interval_count
            }),
          else: body
      end)

    with {:ok, %{"id" => id}} <- call(:post, "/prices", body), do: {:ok, id}
  end

  @impl true
  def parse_event(raw_body, headers) do
    with :ok <- Signature.verify(raw_body, headers, webhook_secret(), @tolerance_s),
         {:ok, decoded} <- Jason.decode(raw_body),
         {:ok, event} <- Payload.event(decoded) do
      {:ok, event}
    else
      {:error, :invalid_signature} -> {:error, :invalid_signature}
      _ -> {:error, :invalid_payload}
    end
  end

  defp call(method, path, body \\ nil) do
    case request(method, path, body) do
      {:ok, %{"data" => data}} -> {:ok, data}
      {:ok, _body} -> {:error, :invalid_response}
      error -> error
    end
  end

  defp request(method, path, body) do
    with {:ok, key} <- key() do
      headers = [
        {"authorization", "Bearer " <> key},
        {"paddle-version", "1"},
        {"accept", "application/json"}
      ]

      case Http.request(method, base_url() <> path, headers, body) do
        {:ok, status, decoded} when status in 200..299 -> {:ok, decoded}
        {:ok, 429, decoded} -> {:error, {:rate_limited, retry_after(decoded)}}
        {:ok, status, decoded} -> {:error, {:http_error, status, decoded}}
        {:error, reason} -> {:error, reason}
      end
    end
  end

  defp retry_after(%{"retry_after" => seconds}) when is_integer(seconds), do: seconds
  defp retry_after(_decoded), do: 60

  defp key do
    if configured?(), do: {:ok, api_key()}, else: {:error, :not_configured}
  end

  defp escape(id), do: URI.encode(id, &URI.char_unreserved?/1)

  defp base_url,
    do: StabileoBilling.presence(settings()[:base_url]) || Map.fetch!(@urls, environment())

  defp environment, do: StabileoBilling.presence(settings()[:environment]) || "sandbox"
  defp api_key, do: StabileoBilling.presence(settings()[:api_key])
  defp client_token, do: StabileoBilling.presence(settings()[:client_token])
  defp webhook_secret, do: StabileoBilling.presence(settings()[:webhook_secret])
  defp settings, do: StabileoBilling.settings()[:paddle] || []

  defp prefixed?(value, prefix) when is_binary(value) and is_binary(prefix),
    do: String.starts_with?(value, prefix)

  defp prefixed?(_value, _prefix), do: false
end
