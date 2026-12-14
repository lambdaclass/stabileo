defmodule StabileoAi.Controllers.ProxyController do
  @moduledoc """
  OpenRouter's answer is relayed as it came, with three exceptions. A 401 or
  402 is about Stabileo's own key or credit, so the caller gets a 503 and never
  the body. A 403 goes out as 400, because the app reads 403 as the service
  being off. A status the web server has no name for goes out as 503 or 400.
  """

  use StabileoUtils.Controller

  require Logger

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.{Requests, Upstream, Usage}

  @own_account [401, 402]

  def chat(conn, _params) do
    with {:ok, started} <- Requests.start(conn.assigns.current_account, conn.body_params) do
      started_at = System.monotonic_time(:millisecond)

      state = %{
        conn: conn,
        status: nil,
        client_open?: true,
        usage: Usage.new(started.stream?)
      }

      result =
        Upstream.post(
          StabileoAi.base_url() <> "/chat/completions",
          [{"authorization", "Bearer " <> started.api_key}],
          started.body,
          state,
          &on_event/2
        )

      duration_ms = System.monotonic_time(:millisecond) - started_at
      settle(result, started.request, duration_ms)
    end
  end

  defp on_event({:status, status, _content_type}, state) when status in @own_account,
    do: %{state | status: status}

  defp on_event({:status, status, content_type}, state) do
    conn =
      state.conn
      |> put_resp_header("content-type", content_type)
      |> put_resp_header("cache-control", "no-store")
      |> send_chunked(relayed_status(status))

    %{state | conn: conn, status: status}
  end

  defp on_event({:data, _data}, %{status: status} = state) when status in @own_account,
    do: state

  defp on_event({:data, data}, %{status: 200} = state),
    do: forward(%{state | usage: Usage.feed(state.usage, data)}, data)

  defp on_event({:data, data}, state), do: forward(state, data)

  defp relayed_status(403), do: 400

  defp relayed_status(status) do
    Plug.Conn.Status.reason_phrase(status)
    status
  rescue
    ArgumentError -> if status >= 500, do: 503, else: 400
  end

  # Reading on after the caller left would hold the account's one request until the answer ends.
  defp forward(state, data) do
    case chunk(state.conn, data) do
      {:ok, conn} -> %{state | conn: conn}
      {:error, _reason} -> {:halt, %{state | client_open?: false}}
    end
  end

  defp settle({:ok, %{status: 200} = state}, request, duration_ms) do
    usage = Usage.result(state.usage)
    if usage == :none, do: Logger.warning("AI request #{request.id} answered without usage")
    close(request, final_status(state), usage, duration_ms)
    state.conn
  end

  defp settle({:ok, %{status: status} = state}, request, duration_ms)
       when status in @own_account do
    Logger.error("AI request #{request.id} refused by OpenRouter with #{status}")
    close(request, "failed", :none, duration_ms)
    StabileoUtils.FallbackController.call(state.conn, {:error, :ai_provider_unavailable})
  end

  defp settle({:ok, state}, request, duration_ms) do
    close(request, "failed", :none, duration_ms)
    state.conn
  end

  defp settle({:error, reason, %{status: status} = state}, request, duration_ms)
       when is_nil(status) or status in @own_account do
    Logger.warning("AI request #{request.id} failed upstream: #{inspect(reason)}")
    close(request, "failed", :none, duration_ms)
    StabileoUtils.FallbackController.call(state.conn, {:error, :ai_provider_error})
  end

  defp settle({:error, reason, state}, request, duration_ms) do
    Logger.warning("AI request #{request.id} cut upstream: #{inspect(reason)}")
    close(request, "failed", Usage.result(state.usage), duration_ms)
    state.conn
  end

  defp final_status(%{client_open?: false}), do: "cancelled"
  defp final_status(state), do: if(Usage.error?(state.usage), do: "failed", else: "completed")

  defp close(request, status, usage, duration_ms) do
    case Requests.finish(request, status, usage, duration_ms) do
      {:ok, _request} -> :ok
      {:error, reason} -> Logger.error("AI request #{request.id} not closed: #{inspect(reason)}")
    end
  end
end
