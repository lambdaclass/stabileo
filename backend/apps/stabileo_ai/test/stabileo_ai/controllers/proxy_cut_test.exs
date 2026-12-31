defmodule StabileoAi.Controllers.ProxyCutTest do
  @moduledoc "The proxy with its real client, over a connection to the provider that drops."

  use StabileoAi.ConnCase, async: false
  use Oban.Testing, repo: StabileoRepo.Repo

  import Ecto.Query
  import ExUnit.CaptureLog

  alias StabileoAi.{InFlight, Ledger, ProviderHttpStub, ScriptedServer, Upstream}
  alias StabileoAi.Workers.GenerationCost
  alias StabileoRepo.Features
  alias StabileoRepo.Schemas.{AiLedgerEntry, AiRequest}

  @path "/chat/completions"
  @chat %{
    "model" => "anthropic/claude-opus-5.5",
    "max_completion_tokens" => 1_000,
    "stream" => true,
    "messages" => [%{"role" => "user", "content" => "hello"}]
  }
  @first_part ~s(data: {"id":"gen-7","choices":[{"index":0,"delta":{"role":"assistant","content":"Half"}}]}\n\n)

  @whole ~s(data: {"id":"gen-6","choices":[],"usage":{"prompt_tokens":1000,"completion_tokens":500,"cost":0.014}}\n\n)

  setup do
    {:ok, _} = Features.set_ai_service_enabled(true)
    account = Factory.insert(:account)

    Repo.transaction(fn ->
      {:ok, _entry, _balance} =
        account.id |> Ledger.lock() |> Ledger.post("admin_grant", 1_000_000)
    end)

    stub = Application.get_env(:stabileo_ai, Upstream)
    openrouter = Application.get_env(:stabileo_ai, :openrouter)
    Application.put_env(:stabileo_ai, Upstream, Upstream.Direct)

    on_exit(fn ->
      Application.put_env(:stabileo_ai, Upstream, stub)
      Application.put_env(:stabileo_ai, :openrouter, openrouter)
    end)

    %{account: account, token: log_in(account)}
  end

  defp requests(account) do
    Repo.all(from(r in AiRequest, where: r.account_id == ^account.id, order_by: r.inserted_at))
  end

  defp charges(account) do
    Repo.all(from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == "usage"))
  end

  defp provider(steps) do
    url = ScriptedServer.start(steps)
    openrouter = Application.get_env(:stabileo_ai, :openrouter)
    Application.put_env(:stabileo_ai, :openrouter, Keyword.put(openrouter, :base_url, url))
  end

  test "an answer cut halfway is asked for once, keeps what arrived and frees the account",
       %{account: account, token: token} do
    provider([
      ScriptedServer.answer(200, @whole),
      {:cut, ScriptedServer.stream_start(@first_part)}
    ])

    assert request(:post, @path, @chat, token).status == 200

    log =
      capture_log(fn ->
        conn = request(:post, @path, @chat, token)
        assert conn.status == 200
        assert conn.resp_body == @first_part
      end)

    assert log =~ "cut upstream: :closed"
    assert ScriptedServer.asked() == 2

    requests = requests(account)
    assert requests |> Enum.map(& &1.status) |> Enum.sort() == ["completed", "failed"]

    cut = Enum.find(requests, &(&1.status == "failed"))
    assert_enqueued(worker: GenerationCost, args: %{"request_id" => cut.id})

    assert [%{ai_request_id: charged}] = charges(account)
    assert charged != cut.id
    assert request(:post, @path, @chat, token).status == 200
  end

  test "cancelled while the server looks whether the quota recovered, it is not asked again", %{
    account: account,
    token: token
  } do
    refusal = ~s({"error":{"code":403,"metadata":{"limit_source":"openrouter_key_limit"}}})
    provider([ScriptedServer.answer(403, refusal, "content-type: application/json\r\n")])

    ProviderHttpStub.stub(fn _ ->
      send(self(), InFlight.stop_message())
      ProviderHttpStub.key()
    end)

    conn = request(:post, @path, @chat, token)

    assert json_body(conn, 503)["error"] == "ai_interrupted"
    assert get_resp_header(conn, "retry-after") == []
    assert length(ProviderHttpStub.requests()) == 1
    assert ScriptedServer.asked() == 1
    assert [%{status: "cancelled", charged_micros: 0, cost_status: nil}] = requests(account)
    assert charges(account) == []
    refute_enqueued(worker: GenerationCost)
    assert request(:post, @path, @chat, token).status == 200
  end

  test "a refusal that never ends is not kept in memory, and is an interruption like any other",
       %{
         account: account,
         token: token
       } do
    more = "10000\r\n#{String.duplicate("a", 65_536)}\r\n"
    start = "HTTP/1.1 502 X\r\ntransfer-encoding: chunked\r\n\r\n"
    provider([{:flood, start, more}])

    assert json_body(request(:post, @path, @chat, token), 503)["error"] == "ai_interrupted"
    assert [%{status: "failed", charged_micros: 0}] = requests(account)
    assert ScriptedServer.asked() == 1
  end
end
