defmodule StabileoAi.ProviderHttpStub do
  @moduledoc """
  `StabileoAi.ProviderHttp` for tests. `stub/1` takes a function of the request
  (`%{method, url, headers, body}`) for the calling process; `stub_everywhere/1` sets it for every
  process, for tests that race. Requests are read back with `requests/0`, from any process.
  """

  @behaviour StabileoAi.ProviderHttp

  @global {__MODULE__, :answer}

  def stub(fun) when is_function(fun, 1) do
    Process.put(:provider_http_answer, fun)
    Process.put(:provider_http_requests, [])
    :ok
  end

  def stub_everywhere(fun) when is_function(fun, 1), do: :persistent_term.put(@global, fun)
  def clear_everywhere, do: :persistent_term.erase(@global)

  def requests, do: Enum.reverse(Process.get(:provider_http_requests, []))

  @impl true
  def request(method, url, headers, body) do
    request = %{method: method, url: url, headers: Map.new(headers), body: body}
    Process.put(:provider_http_requests, [request | Process.get(:provider_http_requests, [])])

    case Process.get(:provider_http_answer) || :persistent_term.get(@global, nil) do
      nil -> {:error, :connection}
      fun -> fun.(request)
    end
  end

  @doc "OpenRouter's answer to `GET /key`, in dollars."
  def key(overrides \\ %{}) do
    data =
      Map.merge(
        %{
          "label" => "sk-or-v1-abc...6ed",
          "limit" => 250,
          "limit_remaining" => 200.5,
          "limit_reset" => "monthly",
          "include_byok_in_limit" => false,
          "usage" => 420.25,
          "usage_daily" => 3.5,
          "usage_weekly" => 20,
          "usage_monthly" => 49.5,
          "byok_usage" => 0,
          "byok_usage_daily" => 0,
          "byok_usage_weekly" => 0,
          "byok_usage_monthly" => 0,
          "budgets" => [],
          "effective_budget" => nil,
          "expires_at" => nil
        },
        overrides
      )

    {:ok, 200, %{}, %{"data" => data}}
  end

  def budget(overrides \\ %{}) do
    Map.merge(
      %{
        "scope" => "key_limit",
        "guardrail_id" => nil,
        "budget_id" => nil,
        "limit_usd" => 250,
        "spend_usd" => 49.5,
        "remaining_usd" => 200.5,
        "reset_interval" => "monthly",
        "resets_at" => "2027-01-01T00:00:00.000Z",
        "include_byok" => false
      },
      overrides
    )
  end
end
