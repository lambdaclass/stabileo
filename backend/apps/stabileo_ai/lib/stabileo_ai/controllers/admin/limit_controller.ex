defmodule StabileoAi.Controllers.Admin.LimitController do
  @moduledoc "Changing what OpenRouter lets this environment's key spend, by the few people who may."

  use StabileoUtils.Controller

  import Plug.Conn, only: [put_status: 2]

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.{Limits, ProviderJSON}
  alias StabileoAi.Limits.Raise
  alias StabileoUtils.RateLimit

  @per_hour 20

  def change(conn, params) do
    %{current_account: admin, current_session_id: session_id} = conn.assigns

    with :ok <- few(admin),
         {:ok, change} <- Limits.change(admin, session_id, params) do
      conn
      |> put_status(if(change.status == "confirmed", do: :ok, else: :accepted))
      |> json(%{data: ProviderJSON.status(conn), change: %{status: change.status}})
    end
  end

  def authorize_raise(conn, params) do
    %{current_account: admin, current_session_id: session_id} = conn.assigns

    with :ok <- few(admin),
         {:ok, _policy} <- Raise.authorize(admin, session_id, params) do
      json(conn, %{data: ProviderJSON.status(conn)})
    end
  end

  def stop_raise(conn, _params) do
    with {:ok, _policy} <- Raise.stop(conn.assigns.current_account) do
      json(conn, %{data: ProviderJSON.status(conn)})
    end
  end

  defp few(admin) do
    with {:error, :rate_limited} <-
           RateLimit.hit("ai_provider_limit", admin.id, @per_hour, 3_600_000),
         do: {:error, :ai_rate_limited}
  end
end
