defmodule StabileoAi.GenerationCostTest do
  use StabileoAi.ConnCase, async: false
  use Oban.Testing, repo: StabileoRepo.Repo

  import Ecto.Query
  import ExUnit.CaptureLog

  alias StabileoAi.{GenerationsStub, Ledger, Requests, UpstreamStub}
  alias StabileoAi.Workers.GenerationCost
  alias StabileoRepo.Features
  alias StabileoRepo.Schemas.{AiLedgerEntry, AiRequest}

  @path "/chat/completions"
  @chat %{
    "model" => "anthropic/claude-opus-5.5",
    "max_completion_tokens" => 1_000,
    "messages" => [%{"role" => "user", "content" => "hello"}],
    "stream" => true
  }
  @first ~s(data: {"id":"gen-cut","choices":[{"index":0,"delta":{"role":"assistant","content":"Hi"}}]}\n\n)
  @processing ~s(: OPENROUTER PROCESSING\n\n)

  setup do
    {:ok, _} = Features.set_ai_service_enabled(true)
    account = Factory.insert(:account)

    Repo.transaction(fn ->
      {:ok, _entry, _balance} =
        account.id |> Ledger.lock() |> Ledger.post("admin_grant", 1_000_000)
    end)

    %{account: account, token: log_in(account)}
  end

  defp row(account), do: Repo.one!(from(r in AiRequest, where: r.account_id == ^account.id))

  defp usage_entries(account),
    do:
      Repo.all(from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == "usage"))

  defp cut_by_timeout(token) do
    UpstreamStub.stub({:cut, 200, "text/event-stream", [@processing, @first], :timeout})
    capture_log(fn -> request(:post, @path, @chat, token) end)
  end

  test "a request cut by the timeout keeps its generation id and is charged the cost OpenRouter reports",
       %{account: account, token: token} do
    cut_by_timeout(token)

    cut = row(account)
    assert cut.status == "failed"
    assert cut.provider_request_id == "gen-cut"
    assert cut.cost_status == "pending"
    assert cut.charged_micros == 0
    assert_enqueued(worker: GenerationCost, args: %{"request_id" => cut.id})

    GenerationsStub.stub([GenerationsStub.report("gen-cut", 0.004)])
    assert :ok = perform_job(GenerationCost, %{"request_id" => cut.id})

    assert [{url, headers}] = GenerationsStub.calls()
    assert url == "https://openrouter.ai/api/v1/generation?id=gen-cut"
    assert headers["authorization"] == "Bearer test-openrouter-key"

    charged = row(account)
    assert charged.cost_status == "fetched"
    assert charged.provider_cost_micros == 4_000
    assert charged.charged_micros == 6_000
    assert charged.input_tokens == 1_000
    assert charged.output_tokens == 120
    assert [entry] = usage_entries(account)
    assert entry.amount_micros == -6_000
    assert entry.ai_request_id == cut.id
    assert Ledger.balance(account.id) == 994_000
  end

  test "a cost OpenRouter does not have yet is asked again, with a doubling wait", %{
    account: account,
    token: token
  } do
    cut_by_timeout(token)
    id = row(account).id

    GenerationsStub.stub([
      {:ok, 404, %{"error" => %{"message" => "Not found"}}},
      GenerationsStub.report("gen-cut", 0.002)
    ])

    assert {:error, :not_ready} = perform_job(GenerationCost, %{"request_id" => id}, attempt: 1)
    assert row(account).cost_status == "pending"
    assert usage_entries(account) == []

    assert :ok = perform_job(GenerationCost, %{"request_id" => id}, attempt: 2)
    assert row(account).charged_micros == 3_000
    assert [_entry] = usage_entries(account)

    assert Enum.map(1..7, &GenerationCost.backoff(%Oban.Job{attempt: &1})) ==
             [2, 4, 8, 16, 32, 64, 128]
  end

  test "a cost that never comes leaves the request uncharged and marked missing, not dropped", %{
    account: account,
    token: token
  } do
    cut_by_timeout(token)
    id = row(account).id
    GenerationsStub.stub([{:ok, 404, %{"error" => %{"message" => "Not found"}}}])

    log =
      capture_log(fn ->
        assert {:cancel, :not_ready} =
                 perform_job(GenerationCost, %{"request_id" => id}, attempt: 8, max_attempts: 8)
      end)

    assert log =~ "no cost from OpenRouter for gen-cut"
    missing = row(account)
    assert missing.cost_status == "missing"
    assert missing.charged_micros == 0
    assert usage_entries(account) == []
    assert Ledger.balance(account.id) == 1_000_000
  end

  test "a request cut before the stream named its generation is closed as missing, with no job",
       %{
         account: account,
         token: token
       } do
    UpstreamStub.stub({:cut, 200, "text/event-stream", [@processing], :timeout})

    log = capture_log(fn -> request(:post, @path, @chat, token) end)

    assert log =~ "cut without a generation id"
    missing = row(account)
    assert missing.status == "failed"
    assert missing.cost_status == "missing"
    assert missing.provider_request_id == nil
    refute_enqueued(worker: GenerationCost)
  end

  test "a generation is never charged twice", %{account: account, token: token} do
    cut_by_timeout(token)
    id = row(account).id
    GenerationsStub.stub([GenerationsStub.report("gen-cut", 0.004)])

    assert :ok = perform_job(GenerationCost, %{"request_id" => id})
    assert :ok = perform_job(GenerationCost, %{"request_id" => id})

    assert {:ok, again} =
             Requests.charge_generation(id, %{
               cost_micros: 9_000,
               input_tokens: 1,
               cached_input_tokens: 0,
               output_tokens: 1
             })

    assert again.charged_micros == 6_000
    assert [entry] = usage_entries(account)
    assert entry.amount_micros == -6_000
    assert length(GenerationsStub.calls()) == 1
  end

  test "a request whose answer reported its cost is never asked again", %{account: account} do
    {:ok, started} = Requests.start(account, Map.delete(@chat, "stream"))

    usage =
      {:ok,
       %{
         cost_micros: 4_000,
         input_tokens: 10,
         cached_input_tokens: 0,
         cache_write_tokens: 0,
         output_tokens: 5,
         provider_request_id: "gen-done"
       }}

    {:ok, done} = Requests.finish(started.request, "completed", usage, 10)
    assert done.cost_status == "reported"

    assert Requests.pending_generation(done.id) == nil
    assert :ok = perform_job(GenerationCost, %{"request_id" => done.id})
    assert GenerationsStub.calls() == []
    assert [_entry] = usage_entries(account)
  end

  test "a request released while it streams has its cost asked of OpenRouter", %{account: account} do
    {:ok, started} = Requests.start(account, @chat)
    :ok = Requests.note_generation(started.request, "gen-stuck")

    capture_log(fn -> assert {:ok, 1} = Requests.release(account.id) end)

    released = row(account)
    assert released.status == "cancelled"
    assert released.cost_status == "pending"
    assert_enqueued(worker: GenerationCost, args: %{"request_id" => released.id})
  end

  test "the sweep closes what a stopped server left started and asks its cost, with nobody back",
       %{
         account: account
       } do
    {:ok, started} = Requests.start(account, @chat)
    :ok = Requests.note_generation(started.request, "gen-left")

    assert :ok = perform_job(StabileoAi.Workers.StaleRequests, %{})
    assert row(account).status == "started"

    long_ago = DateTime.utc_now() |> DateTime.add(-21 * 60) |> DateTime.truncate(:second)
    Repo.update_all(StabileoRepo.Schemas.AiRequest, set: [inserted_at: long_ago])

    capture_log(fn -> assert :ok = perform_job(StabileoAi.Workers.StaleRequests, %{}) end)

    left = row(account)
    assert left.status == "failed"
    assert left.cost_status == "pending"
    assert_enqueued(worker: GenerationCost, args: %{"request_id" => left.id})
  end

  test "asks for the cost over more than four hours before giving up" do
    attempts = GenerationCost.new(%{}).changes.max_attempts
    waits = Enum.map(1..(attempts - 1), &GenerationCost.backoff(%Oban.Job{attempt: &1}))
    assert Enum.sum(waits) > 4 * 3600
  end
end
