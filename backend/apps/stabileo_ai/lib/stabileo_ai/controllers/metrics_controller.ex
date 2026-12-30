defmodule StabileoAi.Controllers.MetricsController do
  @moduledoc """
  This environment's figures, for production's admin site to show beside its own. Read only, and
  opened by a credential that is good for nothing else. Production never answers here.
  """

  use StabileoUtils.Controller

  import Plug.Conn, only: [get_req_header: 2]

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.Monitor
  alias StabileoUtils.RateLimit

  @per_minute 30
  @shortest_token 32

  def show(conn, _params) do
    with {:ok, token} <- offered(),
         :ok <- authorized(get_req_header(conn, "authorization"), token),
         :ok <- few("ai_provider_metrics", "all", @per_minute, 60_000),
         {:ok, card} <- Monitor.metrics() do
      json(conn, %{data: card})
    end
  end

  defp offered do
    token = Monitor.config(:metrics_token)

    if token && byte_size(token) >= @shortest_token && Monitor.environment() != "production",
      do: {:ok, token},
      else: {:error, :not_found}
  end

  defp authorized(["Bearer " <> given], token) do
    if Plug.Crypto.secure_compare(given, token), do: :ok, else: {:error, :unauthorized}
  end

  defp authorized(_header, _token), do: {:error, :unauthorized}

  defp few(bucket, key, limit, period_ms) do
    with {:error, :rate_limited} <- RateLimit.hit(bucket, key, limit, period_ms),
         do: {:error, :ai_rate_limited}
  end
end
