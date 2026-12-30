defmodule StabileoAi.Controllers.ProxyCutTest do
  @moduledoc "The proxy with its real client, over a connection to the provider that drops."

  use StabileoAi.ConnCase, async: false
  use Oban.Testing, repo: StabileoRepo.Repo

  import Ecto.Query
  import ExUnit.CaptureLog

  alias StabileoAi.{Ledger, ScriptedServer, Upstream}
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

    requests =
      Repo.all(from(r in AiRequest, where: r.account_id == ^account.id, order_by: r.inserted_at))

    assert requests |> Enum.map(& &1.status) |> Enum.sort() == ["completed", "failed"]

    cut = Enum.find(requests, &(&1.status == "failed"))
    assert_enqueued(worker: GenerationCost, args: %{"request_id" => cut.id})

    assert [%{ai_request_id: charged}] =
             Repo.all(
               from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == "usage")
             )

    assert charged != cut.id
    assert request(:post, @path, @chat, token).status == 200
  end
end
