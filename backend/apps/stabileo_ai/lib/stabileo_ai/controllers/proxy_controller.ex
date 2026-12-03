defmodule StabileoAi.Controllers.ProxyController do
  @moduledoc """
  A provider's status is relayed as it came, except one the web server has no
  name for (Anthropic's 529, overloaded), which goes out as 503 or 400.
  """

  use StabileoUtils.Controller

  require Logger

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.{Requests, Upstream, Usage}

  @anthropic_version ~r/\A\d{4}-\d{2}-\d{2}\z/

  def anthropic(conn, _params) do
    relay(conn, "anthropic", "/v1/messages", fn key ->
      [{"x-api-key", key}, {"anthropic-version", anthropic_version(conn)}]
    end)
  end

  def openai(conn, _params) do
    relay(conn, "openai", "/v1/chat/completions", fn key ->
      [{"authorization", "Bearer " <> key}]
    end)
  end

  def gemini(conn, _params) do
    relay(conn, "gemini", "/chat/completions", fn key ->
      [{"authorization", "Bearer " <> key}]
    end)
  end

  defp relay(conn, provider, path, headers) do
    with {:ok, started} <-
           Requests.start(conn.assigns.current_account, provider, conn.body_params) do
      started_at = System.monotonic_time(:millisecond)

      state = %{
        conn: conn,
        status: nil,
        client_open?: true,
        usage: Usage.new(provider, started.stream?)
      }

      result =
        Upstream.post(
          StabileoAi.base_url(provider) <> path,
          headers.(started.api_key),
          started.body,
          state,
          &on_event/2
        )

      duration_ms = System.monotonic_time(:millisecond) - started_at
      settle(result, started.request, duration_ms)
    end
  end

  defp on_event({:status, status, content_type}, state) do
    conn =
      state.conn
      |> put_resp_header("content-type", content_type)
      |> put_resp_header("cache-control", "no-store")
      |> send_chunked(relayed_status(status))

    %{state | conn: conn, status: status}
  end

  defp on_event({:data, data}, %{status: 200} = state),
    do: forward(%{state | usage: Usage.feed(state.usage, data)}, data)

  defp on_event({:data, data}, state), do: forward(state, data)

  defp relayed_status(status) do
    Plug.Conn.Status.reason_phrase(status)
    status
  rescue
    ArgumentError -> if status >= 500, do: 503, else: 400
  end

  defp forward(%{client_open?: false} = state, _data), do: state

  defp forward(state, data) do
    case chunk(state.conn, data) do
      {:ok, conn} -> %{state | conn: conn}
      {:error, _reason} -> %{state | client_open?: false}
    end
  end

  defp settle({:ok, %{status: 200} = state}, request, duration_ms) do
    status = if state.client_open?, do: "completed", else: "cancelled"
    usage = Usage.result(state.usage)
    if usage == :none, do: Logger.warning("AI request #{request.id} answered without usage")
    close(request, status, usage, duration_ms)
    state.conn
  end

  defp settle({:ok, state}, request, duration_ms) do
    close(request, "failed", :none, duration_ms)
    state.conn
  end

  defp settle({:error, reason, %{status: nil} = state}, request, duration_ms) do
    Logger.warning("AI request #{request.id} failed upstream: #{inspect(reason)}")
    close(request, "failed", :none, duration_ms)
    StabileoUtils.FallbackController.call(state.conn, {:error, :ai_provider_error})
  end

  defp settle({:error, reason, state}, request, duration_ms) do
    Logger.warning("AI request #{request.id} cut upstream: #{inspect(reason)}")
    close(request, "failed", Usage.result(state.usage), duration_ms)
    state.conn
  end

  defp close(request, status, usage, duration_ms) do
    case Requests.finish(request, status, usage, duration_ms) do
      {:ok, _request} -> :ok
      {:error, reason} -> Logger.error("AI request #{request.id} not closed: #{inspect(reason)}")
    end
  end

  defp anthropic_version(conn) do
    case get_req_header(conn, "anthropic-version") do
      [version] -> if Regex.match?(@anthropic_version, version), do: version, else: "2023-06-01"
      _ -> "2023-06-01"
    end
  end
end
