defmodule StabileoAi.Payments.Stripe do
  @moduledoc """
  Stripe Checkout as a payment source: a hosted page in `payment` mode, cards
  only, and webhooks signed with `Stripe-Signature` (`t=<unix>,v1=<hmac>` over
  `<t>.<raw body>`).
  """

  @behaviour StabileoAi.Payments.Source

  alias StabileoAi.Payments.Http

  @api "https://api.stripe.com"
  @tolerance_s 300
  @checkout_events ~w(checkout.session.completed checkout.session.async_payment_succeeded checkout.session.async_payment_failed checkout.session.expired)

  @impl true
  def configured?, do: secret_key() != nil and webhook_secret() != nil

  @impl true
  def create_checkout(checkout) do
    form = [
      {"mode", "payment"},
      {"client_reference_id", checkout.payment_id},
      {"metadata[payment_id]", checkout.payment_id},
      {"customer_email", checkout.email},
      {"success_url", checkout.success_url},
      {"cancel_url", checkout.cancel_url},
      {"payment_method_types[0]", "card"},
      {"line_items[0][quantity]", "1"},
      {"line_items[0][price_data][currency]", "usd"},
      {"line_items[0][price_data][unit_amount]", Integer.to_string(checkout.amount_cents)},
      {"line_items[0][price_data][product_data][name]", "Stabileo AI balance"}
    ]

    with {:ok, auth} <- auth() do
      case Http.request(:post, base_url() <> "/v1/checkout/sessions", auth, form) do
        {:ok, 200, %{"id" => id, "url" => url}} when is_binary(id) and is_binary(url) ->
          {:ok, %{external_id: id, url: url}}

        {:ok, status, _body} ->
          {:error, {:http_error, status}}

        {:error, reason} ->
          {:error, reason}
      end
    end
  end

  @impl true
  def fetch_checkout(external_id) do
    url =
      base_url() <> "/v1/checkout/sessions/" <> URI.encode(external_id, &URI.char_unreserved?/1)

    with {:ok, auth} <- auth() do
      case Http.request(:get, url, auth) do
        {:ok, 200, %{"id" => ^external_id} = session} -> {:ok, state(session)}
        {:ok, status, _body} -> {:error, {:http_error, status}}
        {:error, reason} -> {:error, reason}
      end
    end
  end

  defp state(session) do
    status =
      cond do
        session["payment_status"] == "paid" -> :paid
        session["status"] == "expired" -> :expired
        true -> :pending
      end

    %{
      status: status,
      amount_cents: session["amount_total"],
      currency: session["currency"],
      external_payment_id: session["payment_intent"]
    }
  end

  @impl true
  def parse_notification(raw_body, headers) do
    with :ok <- verify(raw_body, headers),
         {:ok, %{"type" => type, "data" => %{"object" => %{} = object}}} <- Jason.decode(raw_body) do
      {:ok, notification(type, object)}
    else
      {:error, :invalid_signature} -> {:error, :invalid_signature}
      _ -> {:error, :invalid_payload}
    end
  end

  defp notification(type, %{"id" => id}) when type in @checkout_events and is_binary(id),
    do: {:checkout, id}

  defp notification(type, %{"status" => "succeeded"} = object)
       when type in ["refund.created", "refund.updated"],
       do: reversal(:refund, object)

  defp notification("charge.dispute.created", object), do: reversal(:dispute, object)
  defp notification(_type, _object), do: :ignored

  defp reversal(kind, %{"id" => id, "payment_intent" => intent, "amount" => amount})
       when is_binary(id) and is_binary(intent) and is_integer(amount) and amount > 0,
       do: {kind, %{external_id: id, external_payment_id: intent, amount_cents: amount}}

  defp reversal(_kind, _object), do: :ignored

  defp verify(raw_body, headers) do
    with secret when is_binary(secret) <- webhook_secret(),
         {_name, header} <- List.keyfind(headers, "stripe-signature", 0),
         {:ok, timestamp, signatures} <- signature_parts(header),
         true <- abs(System.system_time(:second) - timestamp) <= @tolerance_s,
         expected = sign(secret, timestamp, raw_body),
         true <- Enum.any?(signatures, &Plug.Crypto.secure_compare(&1, expected)) do
      :ok
    else
      _ -> {:error, :invalid_signature}
    end
  end

  @doc false
  def sign(secret, timestamp, raw_body) do
    :hmac
    |> :crypto.mac(:sha256, secret, "#{timestamp}.#{raw_body}")
    |> Base.encode16(case: :lower)
  end

  defp signature_parts(header) do
    parts = header |> String.split(",") |> Enum.map(&String.split(&1, "=", parts: 2))
    signatures = for ["v1", value] <- parts, do: value

    with [timestamp] <- for(["t", value] <- parts, do: value),
         {seconds, ""} <- Integer.parse(timestamp),
         [_ | _] <- signatures do
      {:ok, seconds, signatures}
    else
      _ -> :error
    end
  end

  defp auth do
    case secret_key() do
      nil -> {:error, :not_configured}
      key -> {:ok, [{"authorization", "Bearer " <> key}]}
    end
  end

  defp base_url, do: presence(settings()[:stripe_base_url]) || @api
  defp secret_key, do: presence(settings()[:stripe_secret_key])
  defp webhook_secret, do: presence(settings()[:stripe_webhook_secret])
  defp settings, do: Application.get_env(:stabileo_ai, :payments, [])

  defp presence(value) when is_binary(value), do: StabileoUtils.presence(value)
  defp presence(_value), do: nil
end
