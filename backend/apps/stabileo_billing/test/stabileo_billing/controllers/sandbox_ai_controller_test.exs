defmodule StabileoBilling.Controllers.SandboxAiControllerTest do
  use StabileoBilling.ConnCase, async: false

  import StabileoBilling.SpendHelpers, only: [grant: 2, reserve!: 2]

  alias StabileoRepo.Schemas.AiCreditHold

  setup do
    account = Factory.insert(:account)
    grant(account, 1_000)
    {:ok, account: account, token: log_in(account)}
  end

  @router StabileoBilling.Router.init([])

  defp chat(token, headers, body) do
    conn =
      :post
      |> Plug.Test.conn("/sandbox/ai/chat/completions", Jason.encode!(body))
      |> Plug.Conn.put_req_header("content-type", "application/json")
      |> Plug.Conn.put_req_header("accept", "application/json")
      |> Plug.Conn.put_req_header("authorization", "Bearer #{token}")

    headers
    |> Enum.reduce(conn, fn {k, v}, c -> Plug.Conn.put_req_header(c, k, v) end)
    |> Plug.Parsers.call(Plug.Parsers.init(parsers: [:json], json_decoder: Jason))
    |> then(&StabileoBilling.Router.call(&1, @router))
  end

  defp headers(hold, step, op \\ "chat"),
    do: [
      {"x-stabileo-ai-reservation", hold.id},
      {"x-stabileo-ai-step", step},
      {"x-stabileo-ai-operation", op}
    ]

  defp body(hold, extra \\ %{}),
    do:
      Map.merge(
        %{"model" => hold.model, "messages" => [%{"role" => "user", "content" => "hola"}]},
        extra
      )

  test "a step answers like the AI service, with what it cost and what the hold has left", %{
    account: account,
    token: token
  } do
    hold = reserve!(account, "chat")
    conn = chat(token, headers(hold, "http-step-01"), body(hold))
    data = json_body(conn, 200)

    assert data["object"] == "chat.completion" and data["model"] == hold.model
    assert [%{"message" => %{"role" => "assistant", "content" => content}}] = data["choices"]
    assert content =~ "simulada"

    charged =
      conn
      |> Plug.Conn.get_resp_header("x-stabileo-ai-charged-micros")
      |> hd()
      |> String.to_integer()

    left =
      conn
      |> Plug.Conn.get_resp_header("x-stabileo-ai-reservation-left-micros")
      |> hd()
      |> String.to_integer()

    assert charged > 0 and charged + left == hold.reserved_micros
    assert Repo.get!(AiCreditHold, hold.id).consumed_micros == charged

    again = chat(token, headers(hold, "http-step-01"), body(hold))
    assert json_body(again, 200) == data
    assert Plug.Conn.get_resp_header(again, "x-stabileo-ai-replayed") == ["true"]
    assert Repo.get!(AiCreditHold, hold.id).consumed_micros == charged
  end

  test "a streamed step comes as server-sent events ending with its usage and [DONE]", %{
    account: account,
    token: token
  } do
    hold = reserve!(account, "chat")
    conn = chat(token, headers(hold, "http-stream-1"), body(hold, %{"stream" => true}))
    assert conn.status == 200
    assert ["text/event-stream" <> _] = Plug.Conn.get_resp_header(conn, "content-type")
    events = conn.resp_body |> String.split("\n\n", trim: true)
    assert List.last(events) == "data: [DONE]"

    chunks =
      events |> Enum.drop(-1) |> Enum.map(&Jason.decode!(String.replace_prefix(&1, "data: ", "")))

    assert hd(chunks)["choices"] |> hd() |> get_in(["delta", "content"]) =~ "simulada"
    assert List.last(chunks)["usage"]["total_tokens"] > 0
  end

  test "errors say which rule refused the step", %{account: account, token: token} do
    hold = reserve!(account, "chat")

    body = json_body(chat(token, headers(hold, "http-bad-01", "build_building"), body(hold)), 409)
    assert body["error"] == "reservation_mismatch" and body["details"]["field"] == "operation"

    body =
      json_body(
        chat(token, headers(hold, "http-bad-02"), body(hold, %{"model" => "openai/gpt-6-astra"})),
        409
      )

    assert body["error"] == "reservation_mismatch" and body["details"]["held"] == hold.model

    json_body(chat(token, headers(hold, "http-bad-03"), body(hold)), 200)

    body =
      json_body(
        chat(
          token,
          headers(hold, "http-bad-03"),
          body(hold, %{"messages" => [%{"role" => "user", "content" => "otra"}]})
        ),
        409
      )

    assert body["error"] == "step_key_reused"

    body =
      json_body(
        chat(
          token,
          [{"x-stabileo-ai-reservation", hold.id}, {"x-stabileo-ai-operation", "chat"}],
          body(hold)
        ),
        422
      )

    assert body["error"] == "validation_error" and body["details"]["x-stabileo-ai-step"]

    body =
      json_body(
        chat(
          token,
          [{"x-stabileo-ai-reservation", hold.id}, {"x-stabileo-ai-step", "http-bad-04"}],
          body(hold)
        ),
        422
      )

    assert body["details"]["x-stabileo-ai-operation"]

    other = log_in(Factory.insert(:account))

    assert json_body(chat(other, headers(hold, "http-bad-05"), body(hold)), 404)["error"] ==
             "not_found"

    body =
      json_body(
        chat(
          token,
          headers(hold, "http-bad-06") ++ [{"x-stabileo-sandbox-outcome", "fail"}],
          body(hold)
        ),
        502
      )

    assert body["error"] == "provider_error"

    {:ok, _} = StabileoBilling.Spend.close(account, hold.id, "completed")

    assert json_body(chat(token, headers(hold, "http-bad-07"), body(hold)), 409)["error"] ==
             "hold_closed"
  end

  test "with billing off it is 403, without a session 401", %{account: account, token: token} do
    hold = reserve!(account, "chat")
    {:ok, _} = StabileoRepo.Features.set_billing_enabled(false)

    assert json_body(chat(token, headers(hold, "http-off-001"), body(hold)), 403)["error"] ==
             "billing_disabled"

    assert json_body(request(:post, "/sandbox/ai/chat/completions", %{}), 401)["error"] ==
             "missing_token"
  end
end
