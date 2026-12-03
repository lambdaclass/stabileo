defmodule StabileoAi.ConfidentialLogsTest do
  use ExUnit.Case, async: true

  alias StabileoAi.ConfidentialLogs

  @secret "truss-model-marker-0451"

  defp crash do
    apply(StabileoAi.RequestBody, :prepare, ["anthropic", %{"model" => @secret}, :extra])
  rescue
    error -> {error, __STACKTRACE__}
  end

  defp event(meta, level \\ :error) do
    {error, stacktrace} = crash()

    %{
      level: level,
      msg: {:string, Exception.format(:error, error, stacktrace)},
      meta: Map.merge(%{crash_reason: {error, stacktrace}, conn: %{params: @secret}}, meta)
    }
  end

  test "a crash report as the web server writes it carries the request's contents" do
    {:string, text} = event(%{}).msg
    assert IO.chardata_to_string(text) =~ @secret
  end

  test "in a flagged process it is replaced by the exception's name and where it was raised" do
    filtered = ConfidentialLogs.filter(event(%{confidential_request: true}), [])

    assert {:string, text} = filtered.msg

    assert text ==
             "AI request crashed: UndefinedFunctionError in StabileoAi.RequestBody.prepare/3 (details withheld)"

    refute inspect(filtered) =~ @secret
    refute Map.has_key?(filtered.meta, :crash_reason)
    refute Map.has_key?(filtered.meta, :conn)
  end

  test "an error with no crash reason is withheld whole" do
    logged = %{
      level: :error,
      msg: {:string, "boom " <> @secret},
      meta: %{confidential_request: true}
    }

    assert ConfidentialLogs.filter(logged, []).msg ==
             {:string, "AI request failed (details withheld)"}
  end

  test "the service's own messages, and anything below an error, pass as written" do
    own = %{
      level: :error,
      msg: {:string, "AI request 1 not closed"},
      meta: %{
        confidential_request: true,
        mfa: {StabileoAi.Controllers.ProxyController, :close, 4}
      }
    }

    assert ConfidentialLogs.filter(own, []) == own

    warning = event(%{confidential_request: true}, :warning)
    assert ConfidentialLogs.filter(warning, []) == warning
  end

  test "a process that is not flagged is left alone" do
    plain = event(%{})
    assert ConfidentialLogs.filter(plain, []) == plain
  end

  test "every route under the AI router flags its process" do
    :logger.update_process_metadata(%{confidential_request: false})

    :get
    |> Plug.Test.conn("/account")
    |> StabileoAi.Router.call(StabileoAi.Router.init([]))

    assert :logger.get_process_metadata()[:confidential_request] == true
  end
end
