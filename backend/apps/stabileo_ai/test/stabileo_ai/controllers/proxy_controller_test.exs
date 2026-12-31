defmodule StabileoAi.Controllers.ProxyControllerTest do
  use StabileoAi.ConnCase, async: false
  use Oban.Testing, repo: StabileoRepo.Repo

  import Ecto.Query
  import ExUnit.CaptureLog

  alias StabileoAi.{
    InFlight,
    Ledger,
    Monitor,
    OpenRouterSim,
    ProviderHttpStub,
    ProviderWorld,
    Requests,
    UpstreamStub
  }

  alias StabileoAi.Limits.Raise
  alias StabileoRepo.Features
  alias StabileoRepo.Schemas.{AiLedgerEntry, AiRequest}

  @path "/chat/completions"
  @chat %{
    "model" => "anthropic/claude-opus-5.5",
    "max_completion_tokens" => 1_000,
    "messages" => [%{"role" => "user", "content" => "hello"}]
  }
  @answer ~s({"id":"gen-9","choices":[{"message":{"role":"assistant","content":"Hi"}}],"usage":{"prompt_tokens":1000,"completion_tokens":500,"cost":0.014}})
  @stream [
    ~s(: OPENROUTER PROCESSING\n\n),
    ~s(data: {"id":"gen-7","choices":[{"index":0,"delta":{"role":"assistant","content":"Hi"}}]}\n\n),
    ~s(data: {"id":"gen-7","choices":[{"index":0,"delta":{"content":""},"finish_reason":"stop"}],"usage":{"prompt_tokens":1000,"completion_tokens":500,"cost":0.014}}\n\n),
    ~s(data: [DONE]\n\n)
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

  defp refused(status, metadata, headers \\ %{}) do
    metadata = Map.reject(metadata, fn {_name, value} -> is_nil(value) end)
    message = "OpenRouter: $250.00 of $250.00 used"
    error = %{error: %{code: status, message: message, metadata: metadata}}
    {:ok, status, headers, [Jason.encode!(error)]}
  end

  defp resend(token) do
    :post
    |> Plug.Test.conn(@path, @chat)
    |> Plug.Conn.put_req_header("accept", "application/json")
    |> Plug.Conn.put_req_header("authorization", "Bearer #{token}")
    |> Plug.Conn.put_req_header("x-stabileo-ai-resend", "1")
    |> StabileoAi.Router.call(StabileoAi.Router.init([]))
  end

  defp usage_entries(account),
    do:
      Repo.all(from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == "usage"))

  test "relays OpenRouter's answer unchanged and charges its cost plus the 50 % markup", %{
    account: account,
    token: token
  } do
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    conn = request(:post, @path, @chat, token)

    assert conn.status == 200
    assert conn.resp_body == @answer
    assert Plug.Conn.get_resp_header(conn, "content-type") == ["application/json"]

    assert [sent] = UpstreamStub.requests()
    assert sent.url == "https://openrouter.ai/api/v1/chat/completions"
    assert sent.headers == %{"authorization" => "Bearer test-openrouter-key"}
    assert sent.body == @chat

    row = request_row(account)
    assert row.status == "completed"
    assert row.provider == "openrouter"
    assert row.model == "anthropic/claude-opus-5.5"
    assert row.input_tokens == 1_000
    assert row.output_tokens == 500
    assert row.provider_cost_micros == 14_000
    assert row.charged_micros == 21_000
    assert row.provider_request_id == "gen-9"

    assert [entry] = usage_entries(account)
    assert entry.amount_micros == -21_000
    assert Ledger.balance(account.id) == 979_000
  end

  test "charges by the markup staff set", %{account: account, token: token} do
    {:ok, _} = Features.set_ai_markup_percent(25)
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    request(:post, @path, @chat, token)

    assert request_row(account).charged_micros == 17_500
  end

  test "sends the request on the model staff chose", %{account: account, token: token} do
    {:ok, _} = Features.set_ai_model("anthropic/claude-sonnet-5.5")
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    request(:post, @path, @chat, token)

    assert [sent] = UpstreamStub.requests()
    assert sent.body["model"] == "anthropic/claude-sonnet-5.5"
    assert request_row(account).model == "anthropic/claude-sonnet-5.5"
  end

  test "relays a stream part by part and charges it once", %{account: account, token: token} do
    UpstreamStub.stub({:ok, 200, "text/event-stream", @stream})

    conn = request(:post, @path, Map.put(@chat, "stream", true), token)

    assert conn.status == 200
    assert conn.resp_body == Enum.join(@stream)
    assert Plug.Conn.get_resp_header(conn, "content-type") == ["text/event-stream"]

    row = request_row(account)
    assert row.status == "completed"
    assert row.charged_micros == 21_000
    assert row.provider_request_id == "gen-7"
    assert length(usage_entries(account)) == 1
  end

  test "an error OpenRouter sends inside a 200 stream closes the request as failed", %{
    account: account,
    token: token
  } do
    error =
      ~s(data: {"id":"gen-7","error":{"code":502,"message":"Provider disconnected unexpectedly"},"choices":[{"index":0,"delta":{"content":""},"finish_reason":"error"}]}\n\n)

    UpstreamStub.stub({:ok, 200, "text/event-stream", [Enum.at(@stream, 1), error]})

    conn = request(:post, @path, Map.put(@chat, "stream", true), token)

    assert conn.status == 200
    assert conn.resp_body =~ "Provider disconnected unexpectedly"

    row = request_row(account)
    assert row.status == "failed"
    assert row.charged_micros == 0
    assert Ledger.balance(account.id) == 1_000_000
  end

  test "an error OpenRouter sends as a 200 body closes the request as failed", %{
    account: account,
    token: token
  } do
    error = ~s({"error":{"code":502,"message":"Your chosen model is down"}})
    UpstreamStub.stub({:ok, 200, "application/json", [error]})

    conn = request(:post, @path, @chat, token)

    assert conn.resp_body == error
    assert request_row(account).status == "failed"
    assert Ledger.balance(account.id) == 1_000_000
  end

  test "a refusal of the request itself is relayed as it came", %{account: account, token: token} do
    error = ~s({"error":{"code":413,"message":"The prompt is too long for this model"}})
    UpstreamStub.stub({:ok, 413, "application/json", [error]})

    conn = request(:post, @path, @chat, token)

    assert conn.status == 413
    assert conn.resp_body == error
    row = request_row(account)
    assert row.status == "failed"
    assert row.failure == "invalid_request"
    assert usage_entries(account) == []
    assert Ledger.balance(account.id) == 1_000_000
  end

  for {status, category} <- [
        {429, "rate_limited"},
        {500, "provider_error"},
        {503, "no_provider"},
        {529, "provider_error"}
      ] do
    test "OpenRouter answering #{status} is an interruption that costs nothing", %{
      account: account,
      token: token
    } do
      error = ~s({"error":{"code":#{unquote(status)},"message":"raw words"}})
      UpstreamStub.stub({:ok, unquote(status), "application/json", [error]})

      conn = request(:post, @path, @chat, token)

      assert json_body(conn, 503)["error"] == "ai_interrupted"
      refute conn.resp_body =~ "raw words"
      assert Plug.Conn.get_resp_header(conn, "retry-after") == []
      assert length(UpstreamStub.requests()) == 1
      assert request_row(account).failure == unquote(category)
      assert Ledger.balance(account.id) == 1_000_000
    end
  end

  test "what moderation refused answers 400 without the text it quotes", %{
    account: account,
    token: token
  } do
    UpstreamStub.stub(
      refused(403, %{"reasons" => ["violence"], "flagged_input" => "my own words"})
    )

    conn = request(:post, @path, @chat, token)

    assert json_body(conn, 400)["error"] == "content_refused"
    refute conn.resp_body =~ "my own words"
    assert request_row(account).failure == "moderation"
  end

  test "a 403 that names no cause is a refusal, not a want of funds", %{
    account: account,
    token: token
  } do
    UpstreamStub.stub(refused(403, %{}))

    {body, log} = with_log(fn -> :post |> request(@path, @chat, token) |> json_body(400) end)

    assert body["error"] == "request_refused"
    assert request_row(account).failure == "forbidden"
    refute log =~ "[error]"
  end

  describe "OpenRouter refusing for Stabileo's own account" do
    for {status, source, category} <- [
          {403, "openrouter_key_limit", "key_limit"},
          {403, "openrouter_workspace_budget", "org_budget"},
          {402, "openrouter_credits", "account_credits"},
          {402, "openrouter_in_flight_budget", "in_flight_budget"},
          {402, nil, "funds_unknown"},
          {401, nil, "credential"}
        ] do
      test "#{status} for #{category}: an interruption, no charge, no details and the account free",
           %{account: account, token: token} do
        UpstreamStub.stub(refused(unquote(status), %{"limit_source" => unquote(source)}))
        ProviderHttpStub.stub(fn _ -> ProviderHttpStub.key(%{"limit_remaining" => 0}) end)

        {conn, log} = with_log(fn -> request(:post, @path, @chat, token) end)

        assert json_body(conn, 503)["error"] == "ai_interrupted"
        refute conn.resp_body =~ "250"
        refute conn.resp_body =~ "OpenRouter"
        assert log =~ "[error]"
        assert log =~ unquote(category)
        refute log =~ "$250.00"

        row = request_row(account)
        assert row.status == "failed"
        assert row.failure == unquote(category)
        assert row.charged_micros == 0
        assert row.provider_cost_micros == 0
        assert row.cost_status == nil
        assert usage_entries(account) == []
        assert Ledger.balance(account.id) == 1_000_000
        refute_enqueued(worker: StabileoAi.Workers.GenerationCost)

        assert {:ok, _next} = Requests.start(account, @chat)
      end
    end

    test "a limit that passes says when the request may be sent again", %{token: token} do
      UpstreamStub.stub(
        refused(402, %{"limit_source" => "openrouter_in_flight_budget"}, %{"retry-after" => "7"})
      )

      conn = request(:post, @path, @chat, token)

      assert json_body(conn, 503)["error"] == "ai_interrupted"
      assert Plug.Conn.get_resp_header(conn, "retry-after") == ["7"]
      assert length(UpstreamStub.requests()) == 1
    end

    test "a request sent again is not offered a third time", %{token: token} do
      UpstreamStub.stub(
        refused(402, %{"limit_source" => "openrouter_in_flight_budget"}, %{"retry-after" => "7"})
      )

      conn = resend(token)

      assert json_body(conn, 503)["error"] == "ai_interrupted"
      assert Plug.Conn.get_resp_header(conn, "retry-after") == []
    end

    test "with room in the quota by then, it is asked again once: one answer and one charge", %{
      account: account,
      token: token
    } do
      UpstreamStub.stub_each([
        refused(403, %{"limit_source" => "openrouter_key_limit"}),
        {:ok, 200, "application/json", [@answer]}
      ])

      ProviderHttpStub.stub(fn _ -> ProviderHttpStub.key() end)

      conn = request(:post, @path, @chat, token)

      assert conn.status == 200
      assert conn.resp_body == @answer
      assert [first, second] = UpstreamStub.requests()
      assert first == second
      row = request_row(account)
      assert row.status == "completed"
      assert row.failure == nil
      assert [entry] = usage_entries(account)
      assert entry.amount_micros == -21_000
    end

    test "with an authorised raise, the user gets one answer and one charge, and never sees the cut",
         %{account: account, token: token} do
      ProviderWorld.put_config([])
      OpenRouterSim.put_config()
      sim = start_supervised!({OpenRouterSim, limit: 250, used: 200})

      ProviderHttpStub.stub(fn request ->
        ProviderWorld.answer_with(sim, request, %{
          credits: ProviderWorld.credits(1_000, 400),
          channel: {:ok, 200, %{}, %{}},
          heartbeat: {:ok, 200, %{}, %{}}
        })
      end)

      on_exit(fn ->
        ProviderWorld.reset_config()
        OpenRouterSim.reset_config()
      end)

      ProviderWorld.in_environment("production", fn ->
        now = DateTime.utc_now() |> DateTime.truncate(:second)
        ProviderWorld.history("production", now, 48, 0.5, 1_200)
        :ok = Monitor.tick(now)
        admin = Factory.insert(:admin)
        {:ok, session} = StabileoAuth.Sessions.create_session(admin)

        {:ok, _policy} =
          Raise.authorize(admin, session.id, %{
            "environment" => "production",
            "trigger_micros" => 30_000_000,
            "step_micros" => 50_000_000,
            "period_cap_micros" => 100_000_000,
            "expires_at" => now |> DateTime.add(10, :day) |> DateTime.to_iso8601()
          })

        OpenRouterSim.set(sim, used: 250)

        UpstreamStub.stub_each([
          refused(403, %{"limit_source" => "openrouter_key_limit"}),
          {:ok, 200, "application/json", [@answer]}
        ])

        conn = request(:post, @path, @chat, token)

        assert conn.status == 200
        assert conn.resp_body == @answer
        assert OpenRouterSim.changes(sim) == [%{limit: 300}]
        assert length(UpstreamStub.requests()) == 2
        assert %{status: "completed", charged_micros: 21_000} = request_row(account)
        assert [%{amount_micros: -21_000}] = usage_entries(account)
      end)
    end

    test "refused twice, it is not asked a third time", %{account: account, token: token} do
      UpstreamStub.stub(refused(403, %{"limit_source" => "openrouter_key_limit"}))
      ProviderHttpStub.stub(fn _ -> ProviderHttpStub.key() end)

      conn = request(:post, @path, @chat, token)

      assert json_body(conn, 503)["error"] == "ai_interrupted"
      assert length(UpstreamStub.requests()) == 2
      assert length(ProviderHttpStub.requests()) == 1
      assert Ledger.balance(account.id) == 1_000_000
    end

    test "a request already sent again is not repeated here either", %{token: token} do
      UpstreamStub.stub(refused(403, %{"limit_source" => "openrouter_key_limit"}))
      ProviderHttpStub.stub(fn _ -> ProviderHttpStub.key() end)

      assert json_body(resend(token), 503)["error"] == "ai_interrupted"
      assert length(UpstreamStub.requests()) == 1
      assert ProviderHttpStub.requests() == []
    end

    test "a quota whose reading fails counts as used up", %{token: token} do
      UpstreamStub.stub(refused(403, %{"limit_source" => "openrouter_key_limit"}))
      ProviderHttpStub.stub(fn _ -> {:error, :timeout} end)

      assert :post |> request(@path, @chat, token) |> json_body(503)
      assert length(UpstreamStub.requests()) == 1
    end
  end

  test "an error inside an answer that had started is kept by category and never asked again", %{
    account: account,
    token: token
  } do
    error =
      ~s(data: {"id":"gen-7","error":{"code":402,"message":"$0 left","metadata":{"limit_source":"openrouter_credits"}},"choices":[]}\n\n)

    UpstreamStub.stub({:ok, 200, "text/event-stream", [Enum.at(@stream, 1), error]})
    ProviderHttpStub.stub(fn _ -> ProviderHttpStub.key() end)

    request(:post, @path, Map.put(@chat, "stream", true), token)

    row = request_row(account)
    assert row.failure == "account_credits"
    assert row.cost_status == "pending"
    assert length(UpstreamStub.requests()) == 1
  end

  test "an unreachable OpenRouter answers 502 and costs nothing", %{
    account: account,
    token: token
  } do
    UpstreamStub.stub({:error, :econnrefused})

    body = :post |> request(@path, @chat, token) |> json_body(502)

    assert body["error"] == "provider_error"
    assert request_row(account).status == "failed"
    assert request_row(account).failure == "connection"
    assert Ledger.balance(account.id) == 1_000_000
  end

  test "a stream cut before OpenRouter reported its cost is closed as failed, its cost asked of OpenRouter",
       %{account: account, token: token} do
    UpstreamStub.stub({:cut, 200, "text/event-stream", Enum.take(@stream, 2), :closed})

    conn = request(:post, @path, Map.put(@chat, "stream", true), token)

    assert conn.status == 200
    row = request_row(account)
    assert row.status == "failed"
    assert row.charged_micros == 0
    assert row.cost_status == "pending"
    assert row.provider_request_id == "gen-7"
  end

  test "a caller gone after the stream named its generation has that generation's cost asked", %{
    account: account,
    token: token
  } do
    parts = [Enum.at(@stream, 1) | List.duplicate(~s(: OPENROUTER PROCESSING\n\n), 40)] ++ @stream
    UpstreamStub.stub({:ok, 200, "text/event-stream", parts})

    conn =
      :post
      |> Plug.Test.conn(@path, Map.put(@chat, "stream", true))
      |> Plug.Conn.put_req_header("accept", "application/json")
      |> Plug.Conn.put_req_header("authorization", "Bearer #{token}")

    {_mod, payload} = conn.adapter

    StabileoAi.Router.call(
      %{conn | adapter: {__MODULE__.GoneClient, payload}},
      StabileoAi.Router.init([])
    )

    row = request_row(account)
    assert row.status == "cancelled"
    assert row.cost_status == "pending"
    assert row.provider_request_id == "gen-7"
    assert row.charged_micros == 0
  end

  test "a stream cut after OpenRouter reported its cost is charged", %{
    account: account,
    token: token
  } do
    UpstreamStub.stub({:cut, 200, "text/event-stream", Enum.take(@stream, 3), :closed})

    request(:post, @path, Map.put(@chat, "stream", true), token)

    row = request_row(account)
    assert row.status == "failed"
    assert row.charged_micros == 21_000
  end

  test "no balance answers 402 and never calls OpenRouter", %{token: _token} do
    broke = Factory.insert(:account)
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    body = :post |> request(@path, @chat, log_in(broke)) |> json_body(402)

    assert body["error"] == "insufficient_balance"
    assert UpstreamStub.requests() == []
  end

  test "an invalid body answers 422 and never calls OpenRouter", %{
    account: account,
    token: token
  } do
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    body =
      :post
      |> request(@path, Map.put(@chat, "model", "anthropic/claude-fable-5.2"), token)
      |> json_body(422)

    assert body["error"] == "validation_error"
    assert body["details"] == %{"model" => ["is not offered"]}
    assert UpstreamStub.requests() == []
    assert Repo.aggregate(from(r in AiRequest, where: r.account_id == ^account.id), :count) == 0
  end

  test "the service switched off answers 403", %{token: token} do
    {:ok, _} = Features.set_ai_service_enabled(false)
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    body = :post |> request(@path, @chat, token) |> json_body(403)

    assert body["error"] == "ai_service_disabled"
    assert UpstreamStub.requests() == []
  end

  test "a caller gone mid-stream stops the call to OpenRouter and frees the account at once", %{
    account: account,
    token: token
  } do
    parts = List.duplicate(~s(: OPENROUTER PROCESSING\n\n), 40) ++ @stream
    UpstreamStub.stub({:ok, 200, "text/event-stream", parts})

    conn =
      :post
      |> Plug.Test.conn(@path, Map.put(@chat, "stream", true))
      |> Plug.Conn.put_req_header("accept", "application/json")
      |> Plug.Conn.put_req_header("authorization", "Bearer #{token}")

    {_mod, payload} = conn.adapter

    StabileoAi.Router.call(
      %{conn | adapter: {__MODULE__.GoneClient, payload}},
      StabileoAi.Router.init([])
    )

    assert UpstreamStub.parts_read() == 1
    row = request_row(account)
    assert row.status == "cancelled"
    assert row.charged_micros == 0
    assert row.cost_status == "missing"
    assert {:ok, _next} = StabileoAi.Requests.start(account, @chat)
  end

  describe "a release while the answer still streams" do
    defp stream_held(account, token, parts) do
      task =
        Task.async(fn ->
          UpstreamStub.stub({:held, 200, "text/event-stream", parts})
          capture_log(fn -> request(:post, @path, Map.put(@chat, "stream", true), token) end)
        end)

      wait_until(fn -> Repo.exists?(from(r in AiRequest, where: r.account_id == ^account.id)) end)
      task
    end

    defp wait_until(ready?, tries \\ 200) do
      cond do
        ready?.() -> :ok
        tries == 0 -> flunk("never became ready")
        true -> Process.sleep(10) && wait_until(ready?, tries - 1)
      end
    end

    test "stops the running call before the next one may start", %{account: account, token: token} do
      task = stream_held(account, token, Enum.take(@stream, 2))
      wait_until(fn -> request_row(account).provider_request_id == "gen-7" end)

      capture_log(fn -> assert {:ok, 1} = Requests.release(account.id) end)

      refute InFlight.running?(account.id)
      Task.await(task)
      row = request_row(account)
      assert row.status == "cancelled"
      assert row.cost_status == "pending"

      assert_enqueued(
        worker: StabileoAi.Workers.GenerationCost,
        args: %{"request_id" => row.id}
      )

      assert {:ok, next} = Requests.start(account, @chat)
      assert next.request.id != row.id
    end

    test "keeps the account's one place while the call cannot stop yet, and stops it once its generation is named",
         %{account: account, token: token} do
      task = stream_held(account, token, Enum.take(@stream, 1))

      assert {:ok, 0} = Requests.release(account.id, 100)

      assert request_row(account).status == "started"
      assert {:error, :ai_request_in_flight} = Requests.start(account, @chat)

      send(task.pid, {:part, Enum.at(@stream, 1)})
      Task.await(task)
      row = request_row(account)
      assert row.status == "cancelled"
      assert row.provider_request_id == "gen-7"
      assert row.cost_status == "pending"
    end
  end

  test "a second request while one is in flight answers 409", %{account: account, token: token} do
    {:ok, _started} = StabileoAi.Requests.start(account, @chat)
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})

    body = :post |> request(@path, @chat, token) |> json_body(409)

    assert body["error"] == "request_in_flight"
    assert UpstreamStub.requests() == []
  end

  test "signed out, or with an admin token, answers 401" do
    assert :post |> request(@path, @chat) |> json_body(401) |> Map.get("error") ==
             "missing_token"

    admin = Factory.insert(:admin)

    assert :post
           |> request(@path, @chat, admin_log_in(admin))
           |> json_body(401)
           |> Map.get("error") == "invalid_token"
  end

  test "the old per-provider paths are gone", %{token: token} do
    assert_raise Phoenix.Router.NoRouteError, fn ->
      request(:post, "/anthropic/v1/messages", @chat, token)
    end
  end

  test "Stabileo's key is in no response", %{token: token} do
    UpstreamStub.stub({:error, :econnrefused})
    failed = request(:post, @path, @chat, token)
    UpstreamStub.stub({:ok, 200, "application/json", [@answer]})
    refused = request(:post, @path, Map.put(@chat, "n", 1), token)

    for conn <- [failed, refused] do
      refute conn.resp_body =~ "test-openrouter-key"
      refute inspect(conn.resp_headers) =~ "test-openrouter-key"
    end
  end
end

defmodule StabileoAi.Controllers.ProxyControllerTest.GoneClient do
  @moduledoc "The test adapter, but the caller has hung up: every chunk fails."
  @behaviour Plug.Conn.Adapter

  for {name, arity} <- Plug.Adapters.Test.Conn.__info__(:functions),
      name not in [:chunk, :conn] do
    args = Macro.generate_arguments(arity, __MODULE__)
    @impl true
    def unquote(name)(unquote_splicing(args)),
      do: Plug.Adapters.Test.Conn.unquote(name)(unquote_splicing(args))
  end

  @impl true
  def chunk(_payload, _body), do: {:error, :closed}
end
