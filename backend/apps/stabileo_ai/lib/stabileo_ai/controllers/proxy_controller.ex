defmodule StabileoAi.Controllers.ProxyController do
  @moduledoc """
  OpenRouter's answer is relayed as it came, and so is a refusal of the request itself. Any other
  refusal goes out in Stabileo's words: what has to do with its key, its credit or OpenRouter being
  down is a 503 `ai_interrupted`, and a 403 is a 400, because the app reads 403 as the service being
  off. `retry-after` on the 503 says the request was refused before generating and may be sent once
  more after that many seconds, with `x-stabileo-ai-resend`.

  A refusal for want of quota is asked again here, once, when the quota has room by then.
  """

  use StabileoUtils.Controller

  require Logger

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.{Failures, InFlight, ProviderFailure, Recovery, Requests, Upstream, Usage}

  alias StabileoUtils.FallbackController

  @resend "x-stabileo-ai-resend"
  @longest_refusal 256_000

  def chat(conn, _params) do
    InFlight.run(conn.assigns.current_account.id, fn -> run(conn) end)
  end

  defp run(conn) do
    with {:ok, started} <- Requests.start(conn.assigns.current_account, conn.body_params) do
      started_at = System.monotonic_time(:millisecond)

      state = %{
        conn: conn,
        request: started.request,
        status: nil,
        headers: %{},
        refusal: "",
        resent?: get_req_header(conn, @resend) != [],
        client_open?: true,
        generation: nil,
        usage: Usage.new(started.stream?)
      }

      result = started |> ask(state) |> ask_again(started, state, since(started_at))
      settle(result, started.request, since(started_at))
    end
  end

  defp since(started_at), do: System.monotonic_time(:millisecond) - started_at

  defp ask(started, state) do
    Upstream.post(
      StabileoAi.base_url() <> "/chat/completions",
      [{"authorization", "Bearer " <> started.api_key}],
      started.body,
      state,
      &on_event/2
    )
  end

  defp ask_again(
         {:ok, %{status: status, resent?: false, client_open?: true} = refused} = result,
         started,
         state,
         waited_ms
       )
       when status != 200 do
    failure = failure(refused)

    if ProviderFailure.before_generation?(failure) and Recovery.recovered?(failure, waited_ms),
      do: ask(started, %{state | resent?: true}),
      else: result
  end

  defp ask_again(result, _started, _state, _waited_ms), do: result

  # Stopped before OpenRouter named the generation, its cost could never be asked: read on until it does.
  defp on_event(:stop, %{generation: nil} = state), do: %{state | client_open?: false}
  defp on_event(:stop, state), do: {:halt, %{state | client_open?: false}}

  defp on_event({:status, 200, headers}, state) do
    conn =
      state.conn
      |> put_resp_header("content-type", content_type(headers))
      |> put_resp_header("cache-control", "no-store")
      |> send_chunked(200)

    %{state | conn: conn, status: 200}
  end

  defp on_event({:status, status, headers}, state),
    do: %{state | status: status, headers: headers}

  defp on_event({:data, data}, %{status: 200} = state),
    do: state |> read(data) |> note_generation() |> forward(data)

  defp on_event({:data, data}, %{refusal: refusal} = state)
       when byte_size(refusal) + byte_size(data) > @longest_refusal,
       do: {:halt, %{state | refusal: ""}}

  defp on_event({:data, data}, state), do: %{state | refusal: state.refusal <> data}

  defp content_type(headers), do: headers["content-type"] || "application/json"

  defp read(state, data), do: %{state | usage: Usage.feed(state.usage, data)}

  defp note_generation(%{generation: nil, usage: %{request_id: id}} = state) when is_binary(id) do
    :ok = Requests.note_generation(state.request, id)
    %{state | generation: id}
  end

  defp note_generation(state), do: state

  # Reading on after the caller left would hold the account's one request until the answer ends.
  defp forward(%{client_open?: false, generation: id} = state, _data) when is_binary(id),
    do: {:halt, state}

  defp forward(state, data) do
    case chunk(state.conn, data) do
      {:ok, conn} -> %{state | conn: conn}
      {:error, _reason} -> {:halt, %{state | client_open?: false}}
    end
  end

  defp settle({:ok, %{status: 200} = state}, request, duration_ms) do
    Failures.note(request, state.usage |> Usage.error() |> ProviderFailure.within_answer())

    case Usage.result(state.usage) do
      :none ->
        Logger.warning("AI request #{request.id} ended without usage: asking OpenRouter its cost")
        close_cut(request, final_status(state), state, duration_ms)

      usage ->
        close(request, final_status(state), usage, duration_ms)
    end

    state.conn
  end

  defp settle({:ok, state}, request, duration_ms) do
    failure = failure(state)
    Failures.note(request, failure)
    close(request, "failed", :none, duration_ms)
    refuse(state, failure)
  end

  # Stopped before anything was sent.
  defp settle({:error, :stopped, state}, request, duration_ms) do
    close(request, "cancelled", :none, duration_ms)
    FallbackController.call(state.conn, {:error, {:ai_interrupted, nil}})
  end

  defp settle({:error, reason, %{status: status} = state}, request, duration_ms)
       when status != 200 do
    Logger.warning("AI request #{request.id} failed upstream: #{inspect(reason)}")
    Failures.note(request, ProviderFailure.unreachable(reason))
    close(request, "failed", :none, duration_ms)
    FallbackController.call(state.conn, {:error, :ai_provider_error})
  end

  defp settle({:error, reason, state}, request, duration_ms) do
    Logger.warning("AI request #{request.id} cut upstream: #{inspect(reason)}")
    Failures.note(request, ProviderFailure.unreachable(reason))

    case Usage.result(state.usage) do
      :none -> close_cut(request, "failed", state, duration_ms)
      usage -> close(request, "failed", usage, duration_ms)
    end

    state.conn
  end

  defp failure(state),
    do: ProviderFailure.classify(state.status, state.headers, state.refusal)

  defp refuse(state, %ProviderFailure{category: "invalid_request"}) do
    state.conn
    |> put_resp_header("content-type", content_type(state.headers))
    |> put_resp_header("cache-control", "no-store")
    |> send_resp(relayed_status(state.status), state.refusal)
  end

  defp refuse(state, %ProviderFailure{category: "moderation"}),
    do: FallbackController.call(state.conn, {:error, :ai_content_refused})

  defp refuse(state, %ProviderFailure{category: "forbidden"}),
    do: FallbackController.call(state.conn, {:error, :ai_request_refused})

  defp refuse(state, failure) do
    wait = if state.resent?, do: nil, else: failure.retry_after
    FallbackController.call(state.conn, {:error, {:ai_interrupted, wait}})
  end

  defp relayed_status(status) do
    Plug.Conn.Status.reason_phrase(status)
    status
  rescue
    ArgumentError -> 400
  end

  defp final_status(%{client_open?: false}), do: "cancelled"
  defp final_status(state), do: if(Usage.error?(state.usage), do: "failed", else: "completed")

  defp close_cut(request, status, state, duration_ms) do
    generation = state.generation || state.usage.request_id

    case Requests.finish_cut(request, status, generation, duration_ms) do
      {:ok, _request} -> :ok
      {:error, reason} -> Logger.error("AI request #{request.id} not closed: #{inspect(reason)}")
    end
  end

  defp close(request, status, usage, duration_ms) do
    case Requests.finish(request, status, usage, duration_ms) do
      {:ok, _request} -> :ok
      {:error, reason} -> Logger.error("AI request #{request.id} not closed: #{inspect(reason)}")
    end
  end
end
