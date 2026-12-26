defmodule StabileoBilling.Controllers.SandboxAiController do
  @moduledoc """
  The sandbox's AI route, shaped like the AI service's `/chat/completions` so the app's
  OpenAI-compatible client reaches it unchanged: the hold and the step go in
  `X-Stabileo-AI-Reservation` and `X-Stabileo-AI-Step`. A streamed request gets the answer as
  server-sent events, in one piece, then its usage.
  """

  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoBilling.SandboxAi

  def chat(conn, _params) do
    with :ok <- enabled(),
         {:ok, result} <-
           SandboxAi.step(conn.assigns.current_account, meta(conn), conn.body_params) do
      reply(conn, result, conn.body_params["stream"] == true)
    end
  end

  defp reply(_conn, %{failed: true}, _stream?), do: {:error, :ai_provider_error}

  defp reply(conn, result, stream?) do
    conn =
      conn
      |> put_resp_header("x-stabileo-ai-charged-micros", Integer.to_string(result.charged_micros))
      |> put_resp_header(
        "x-stabileo-ai-reservation-left-micros",
        Integer.to_string(result.hold.reserved_micros - result.hold.consumed_micros)
      )
      |> put_resp_header("x-stabileo-ai-replayed", to_string(result.replayed))
      |> put_resp_header("cache-control", "no-store")

    if stream?, do: stream(conn, result.response), else: json(conn, result.response)
  end

  defp stream(conn, response) do
    [choice] = response["choices"]

    base =
      Map.take(response, ["id", "created", "model"]) |> Map.put("object", "chat.completion.chunk")

    chunks = [
      Map.put(base, "choices", [
        %{
          "index" => 0,
          "delta" => %{"role" => "assistant", "content" => choice["message"]["content"]},
          "finish_reason" => nil
        }
      ]),
      Map.put(base, "choices", [%{"index" => 0, "delta" => %{}, "finish_reason" => "stop"}]),
      base |> Map.put("choices", []) |> Map.put("usage", response["usage"])
    ]

    conn =
      conn
      |> put_resp_content_type("text/event-stream")
      |> send_chunked(200)

    conn =
      Enum.reduce(chunks, conn, fn c, conn ->
        {:ok, conn} = chunk(conn, "data: " <> Jason.encode!(c) <> "\n\n")
        conn
      end)

    {:ok, conn} = chunk(conn, "data: [DONE]\n\n")
    conn
  end

  defp meta(conn) do
    %{
      hold_id: header(conn, "x-stabileo-ai-reservation"),
      step_key: header(conn, "x-stabileo-ai-step"),
      operation: header(conn, "x-stabileo-ai-operation"),
      fail: header(conn, "x-stabileo-sandbox-outcome") == "fail"
    }
  end

  defp header(conn, name), do: conn |> get_req_header(name) |> List.first()

  defp enabled, do: if(StabileoBilling.enabled?(), do: :ok, else: {:error, :billing_disabled})
end
