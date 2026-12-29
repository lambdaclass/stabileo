defmodule StabileoWeb.AiConfidentialLogsTest do
  use ExUnit.Case, async: false

  import ExUnit.CaptureLog

  @secret "truss-model-marker-0451"

  defmodule Crashing do
    @moduledoc false

    def init(opts), do: opts

    def call(%Plug.Conn{request_path: "/ai"} = conn, _opts) do
      StabileoAi.ConfidentialLogs.mark()
      handle(conn, conn.query_string)
    end

    def call(conn, _opts), do: handle(conn, conn.query_string)

    defp handle(_conn, "never" <> _rest), do: :ok
  end

  setup do
    server =
      start_supervised!({Bandit, plug: Crashing, port: 0, ip: {127, 0, 0, 1}, startup_log: false})

    {:ok, {_ip, port}} = ThousandIsland.listener_info(server)
    %{url: "http://127.0.0.1:#{port}"}
  end

  defp get(url) do
    {:ok, {{_version, status, _reason}, _headers, _body}} =
      :httpc.request(:get, {to_charlist(url), []}, [], [])

    status
  end

  defp logged(url) do
    log = capture_log(fn -> assert get(url) == 500 end)
    assert log != ""
    log
  end

  test "a crash while serving an AI request is logged without the request's contents", %{url: url} do
    log = logged(url <> "/ai?" <> @secret)

    refute log =~ @secret
    assert log =~ "AI request crashed: FunctionClauseError"
    assert log =~ "(details withheld)"
  end

  test "the same crash anywhere else is logged in full", %{url: url} do
    assert logged(url <> "/other?" <> @secret) =~ @secret
  end
end
