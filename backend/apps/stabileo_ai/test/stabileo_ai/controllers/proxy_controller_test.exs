defmodule StabileoAi.Controllers.ProxyControllerTest do
  use StabileoAi.ConnCase, async: false

  import Ecto.Query

  alias StabileoAi.{Ledger, UpstreamStub}
  alias StabileoRepo.Features
  alias StabileoRepo.Schemas.{AiLedgerEntry, AiRequest}

  @anthropic %{
    "model" => "claude-opus-5-5",
    "max_tokens" => 1_000,
    "messages" => [%{"role" => "user", "content" => "hello"}]
  }
  @openai %{
    "model" => "gpt-6-astra",
    "max_completion_tokens" => 1_000,
    "messages" => [%{"role" => "user", "content" => "hello"}]
  }
  @answer ~s({"id":"msg_9","type":"message","content":[{"type":"text","text":"Hi"}],"usage":{"input_tokens":1000,"output_tokens":500}})
  @stream [
    ~s(event: message_start\ndata: {"type":"message_start","message":{"id":"msg_7","usage":{"input_tokens":1000,"output_tokens":1}}}\n\n),
    ~s(event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}\n\n),
    ~s(event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":500}}\n\n)
  ]

  setup do
    {:ok, _} = Features.set_ai_service_enabled(true)
    account = Factory.insert(:account)

    Repo.transaction(fn ->
      {:ok, _entry, _balance} =
        account.id |> Ledger.lock() |> Ledger.post("admin_grant", 1_000_000)
    end)

    %{account: account, token: log_in(account)}
  end

  defp request_row(account),
    do: Repo.one!(from(r in AiRequest, where: r.account_id == ^account.id))

  defp usage_entries(account),
    do:
      Repo.all(from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == "usage"))

  test "relays an Anthropic answer unchanged and charges it", %{account: account, token: token} do
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    conn = request(:post, "/anthropic/v1/messages", @anthropic, token)

    assert conn.status == 200
    assert conn.resp_body == @answer
    assert Plug.Conn.get_resp_header(conn, "content-type") == ["application/json"]

    assert [sent] = UpstreamStub.requests()
    assert sent.url == "https://api.anthropic.com/v1/messages"
    assert sent.headers["x-api-key"] == "test-anthropic-key"
    assert sent.headers["anthropic-version"] == "2023-06-01"
    assert sent.body == @anthropic

    row = request_row(account)
    assert row.status == "completed"
    assert row.input_tokens == 1_000
    assert row.output_tokens == 500
    assert row.charged_micros == 14_000
    assert row.provider_request_id == "msg_9"

    assert [entry] = usage_entries(account)
    assert entry.amount_micros == -14_000
    assert Ledger.balance(account.id) == 986_000
  end

  test "relays a stream part by part and charges it once", %{account: account, token: token} do
    UpstreamStub.stub({:ok, 200, "text/event-stream", @stream})

    conn = request(:post, "/anthropic/v1/messages", Map.put(@anthropic, "stream", true), token)

    assert conn.status == 200
    assert conn.resp_body == Enum.join(@stream)
    assert Plug.Conn.get_resp_header(conn, "content-type") == ["text/event-stream"]
    assert request_row(account).charged_micros == 14_000
    assert length(usage_entries(account)) == 1
  end

  test "passes the client's Anthropic version through when it is a date", %{token: token} do
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    :post
    |> Plug.Test.conn("/anthropic/v1/messages", @anthropic)
    |> Plug.Conn.put_req_header("authorization", "Bearer #{token}")
    |> Plug.Conn.put_req_header("anthropic-version", "2026-10-21")
    |> StabileoAi.Router.call(StabileoAi.Router.init([]))

    assert [sent] = UpstreamStub.requests()
    assert sent.headers["anthropic-version"] == "2026-10-21"
  end

  test "relays an OpenAI answer with Stabileo's key", %{account: account, token: token} do
    body =
      ~s({"id":"chatcmpl-1","choices":[],"usage":{"prompt_tokens":100,"completion_tokens":10}})

    UpstreamStub.stub({:ok, 200, "application/json", [body]})

    conn = request(:post, "/openai/v1/chat/completions", @openai, token)

    assert conn.status == 200
    assert conn.resp_body == body
    assert [sent] = UpstreamStub.requests()
    assert sent.url == "https://api.openai.com/v1/chat/completions"
    assert sent.headers["authorization"] == "Bearer test-openai-key"
    assert request_row(account).charged_micros == 100 * 10 + 10 * 50
  end

  test "relays a Gemini answer in OpenAI's shape and counts its thinking as output", %{
    account: account,
    token: token
  } do
    body =
      ~s({"id":"gem-1","choices":[],"usage":{"prompt_tokens":100,"completion_tokens":10,"total_tokens":150}})

    UpstreamStub.stub({:ok, 200, "application/json", [body]})

    params = %{@openai | "model" => "gemini-4-neon"}
    conn = request(:post, "/gemini/v1/chat/completions", params, token)

    assert conn.status == 200
    assert conn.resp_body == body
    assert [sent] = UpstreamStub.requests()
    assert sent.url == "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
    assert sent.headers["authorization"] == "Bearer test-gemini-key"

    row = request_row(account)
    assert row.provider == "gemini"
    assert row.input_tokens == 100
    assert row.output_tokens == 50
    assert row.charged_micros == 100 * 3 + 50 * 15
  end

  test "a provider's own status is relayed when the web server has a name for it", %{token: token} do
    error = ~s({"type":"error","error":{"type":"rate_limit_error","message":"Slow down"}})
    UpstreamStub.stub({:ok, 429, "application/json", [error]})

    conn = request(:post, "/anthropic/v1/messages", @anthropic, token)

    assert conn.status == 429
    assert conn.resp_body == error
  end

  test "a provider error is relayed and costs nothing; an unnamed 529 goes out as 503", %{
    account: account,
    token: token
  } do
    error = ~s({"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}})
    UpstreamStub.stub({:ok, 529, "application/json", [error]})

    conn = request(:post, "/anthropic/v1/messages", @anthropic, token)

    assert conn.status == 503
    assert conn.resp_body == error
    assert request_row(account).status == "failed"
    assert usage_entries(account) == []
    assert Ledger.balance(account.id) == 1_000_000
  end

  test "an unreachable provider answers 502 and costs nothing", %{account: account, token: token} do
    UpstreamStub.stub({:error, :econnrefused})

    body = :post |> request("/anthropic/v1/messages", @anthropic, token) |> json_body(502)

    assert body["error"] == "provider_error"
    assert request_row(account).status == "failed"
    assert Ledger.balance(account.id) == 1_000_000
  end

  test "a stream the provider cuts is charged for what it reported", %{
    account: account,
    token: token
  } do
    UpstreamStub.stub({:cut, 200, "text/event-stream", Enum.take(@stream, 2), :closed})

    conn = request(:post, "/anthropic/v1/messages", Map.put(@anthropic, "stream", true), token)

    assert conn.status == 200
    row = request_row(account)
    assert row.status == "failed"
    assert row.input_tokens == 1_000
    assert row.output_tokens == 1
    assert row.charged_micros == 1_000 * 4 + 20
  end

  test "no balance answers 402 and never calls the provider", %{token: _token} do
    broke = Factory.insert(:account)
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    body = :post |> request("/anthropic/v1/messages", @anthropic, log_in(broke)) |> json_body(402)

    assert body["error"] == "insufficient_balance"
    assert UpstreamStub.requests() == []
  end

  test "an invalid body answers 422 and never calls the provider", %{
    account: account,
    token: token
  } do
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    body =
      :post
      |> request(
        "/anthropic/v1/messages",
        Map.put(@anthropic, "model", "claude-fable-5-2"),
        token
      )
      |> json_body(422)

    assert body["error"] == "validation_error"
    assert body["details"] == %{"model" => ["is not offered"]}
    assert UpstreamStub.requests() == []
    assert Repo.aggregate(from(r in AiRequest, where: r.account_id == ^account.id), :count) == 0
  end

  test "the service switched off answers 403", %{token: token} do
    {:ok, _} = Features.set_ai_service_enabled(false)
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    body = :post |> request("/openai/v1/chat/completions", @openai, token) |> json_body(403)

    assert body["error"] == "ai_service_disabled"
    assert UpstreamStub.requests() == []
  end

  test "a second request while one is in flight answers 409", %{account: account, token: token} do
    {:ok, _started} = StabileoAi.Requests.start(account, "anthropic", @anthropic)
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    body = :post |> request("/anthropic/v1/messages", @anthropic, token) |> json_body(409)

    assert body["error"] == "request_in_flight"
    assert UpstreamStub.requests() == []
  end

  test "signed out, or with an admin token, answers 401" do
    assert :post
           |> request("/anthropic/v1/messages", @anthropic)
           |> json_body(401)
           |> Map.get("error") ==
             "missing_token"

    admin = Factory.insert(:admin)

    assert :post
           |> request("/anthropic/v1/messages", @anthropic, admin_log_in(admin))
           |> json_body(401)
           |> Map.get("error") == "invalid_token"
  end

  test "Stabileo's key is in no response", %{token: token} do
    UpstreamStub.stub({:error, :econnrefused})
    failed = request(:post, "/anthropic/v1/messages", @anthropic, token)
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})
    refused = request(:post, "/anthropic/v1/messages", Map.put(@anthropic, "n", 1), token)

    for conn <- [failed, refused] do
      refute conn.resp_body =~ "test-anthropic-key"
      refute inspect(conn.resp_headers) =~ "test-anthropic-key"
    end
  end
end
