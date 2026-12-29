defmodule StabileoAi.PaymentsHttpStub do
  @moduledoc """
  `StabileoAi.Payments.Http` for tests. `stub/1` takes a function of the request
  (`%{method, url, headers, form}`) for the calling process; `stub_everywhere/1`
  sets it for every process, for tests that race. Requests made by the calling
  process are read back with `requests/0`.
  """

  @behaviour StabileoAi.Payments.Http

  @global {__MODULE__, :answer}

  def stub(fun) when is_function(fun, 1) do
    Process.put(:payments_http_answer, fun)
    Process.put(:payments_http_requests, [])
    :ok
  end

  def stub_everywhere(fun) when is_function(fun, 1), do: :persistent_term.put(@global, fun)
  def clear_everywhere, do: :persistent_term.erase(@global)

  def requests, do: Enum.reverse(Process.get(:payments_http_requests, []))

  @impl true
  def request(method, url, headers, form) do
    request = %{method: method, url: url, headers: Map.new(headers), form: Map.new(form)}
    Process.put(:payments_http_requests, [request | Process.get(:payments_http_requests, [])])

    case Process.get(:payments_http_answer) || :persistent_term.get(@global, nil) do
      nil -> {:error, :unstubbed}
      fun -> fun.(request)
    end
  end

  @doc "A Stripe Checkout Session as the API answers it."
  def session(id, overrides \\ %{}) do
    Map.merge(
      %{
        "id" => id,
        "object" => "checkout.session",
        "url" => "https://checkout.stripe.test/c/pay/" <> id,
        "status" => "open",
        "payment_status" => "unpaid",
        "amount_total" => 1_000,
        "currency" => "usd",
        "payment_intent" => nil
      },
      overrides
    )
  end

  def paid_session(id, overrides \\ %{}) do
    session(
      id,
      Map.merge(
        %{"status" => "complete", "payment_status" => "paid", "payment_intent" => "pi_" <> id},
        overrides
      )
    )
  end

  @doc "A signed Stripe event: `{raw_body, headers}`."
  def event(type, object, opts \\ []) do
    raw = Jason.encode!(%{id: "evt_1", type: type, data: %{object: object}})
    timestamp = Keyword.get(opts, :at, System.system_time(:second))
    secret = Keyword.get(opts, :secret, "whsec_test_secret")
    signature = StabileoAi.Payments.Stripe.sign(secret, timestamp, raw)
    {raw, [{"stripe-signature", "t=#{timestamp},v1=#{signature}"}]}
  end
end
