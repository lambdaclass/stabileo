defmodule StabileoAi.Controllers.Admin.ProviderController do
  @moduledoc "What Stabileo AI may still spend at OpenRouter, and how staff are told."

  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.{Monitor, ProviderJSON}
  alias StabileoAi.Monitor.Settings
  alias StabileoUtils.RateLimit

  @refreshes_per_minute 6
  @tests_per_hour 6

  def show(conn, _params), do: json(conn, %{data: ProviderJSON.status(conn)})

  def refresh(conn, _params) do
    with :ok <- few("ai_provider_refresh", "all", @refreshes_per_minute, 60_000) do
      :ok = Monitor.refresh()
      json(conn, %{data: ProviderJSON.status(conn)})
    end
  end

  def settings(conn, params) do
    with {:ok, _settings} <- Settings.update(conn.assigns.current_account, params) do
      json(conn, %{data: ProviderJSON.status(conn)})
    end
  end

  def acknowledge(conn, %{"id" => id}) do
    with {:ok, _alert} <- Monitor.acknowledge(id, conn.assigns.current_account) do
      json(conn, %{data: ProviderJSON.status(conn)})
    end
  end

  def test(conn, _params) do
    with :ok <- few("ai_provider_test", "all", @tests_per_hour, 3_600_000),
         {:ok, _channel} <- Monitor.test_channel() do
      json(conn, %{data: ProviderJSON.status(conn)})
    end
  end

  defp few(bucket, key, limit, period_ms) do
    with {:error, :rate_limited} <- RateLimit.hit(bucket, key, limit, period_ms),
         do: {:error, :ai_rate_limited}
  end
end
