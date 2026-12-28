defmodule StabileoBilling.SandboxAiTest do
  @moduledoc """
  The sandbox AI route enforces spending on the server: whose hold, which operation, model and
  sheets, how much is left, each step once, and the cost measured here.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.SpendHelpers, except: [credits: 1]

  alias StabileoAi.Holds
  alias StabileoBilling.{SandboxAi, Spend}
  alias StabileoBilling.SandboxAi.Provider
  alias StabileoRepo.Schemas.{AiCreditHold, AiLedgerEntry, AiRequest}

  setup do
    account = Factory.insert(:account)
    grant(account, 1_000)
    {:ok, account: account}
  end

  defp usage_count(hold) do
    source = "hold:" <> hold.id
    Repo.aggregate(from(e in AiLedgerEntry, where: e.source == ^source), :count)
  end

  test "a step is charged what the server measured, never what the request says", %{
    account: account
  } do
    hold = reserve!(account, "chat")
    body = body(hold, "¿Qué sección uso?", %{"charge" => 1, "credits" => 0})
    {:ok, r} = step(account, hold, "step-measured-1", body: body)

    assert r.charged_micros > 0 and not r.replayed
    assert r.response["usage"]["prompt_tokens"] == Provider.input_tokens(body)

    [entry] = Holds.usage_entries(hold)
    assert entry.amount_micros == -r.charged_micros and entry.external_id == "step-measured-1"
    assert Repo.get!(AiCreditHold, hold.id).consumed_micros == r.charged_micros
    assert kinds(hold) == ["reserved", "executing", "consumed"]
    conserved!(account)
  end

  test "the answer is cut to what is left, so a step never costs more than its hold has", %{
    account: account
  } do
    hold = reserve!(account, "chat", %{"tier" => "economico"})
    assert hold.reserved_micros == credits(1)

    {:ok, r} =
      step(account, hold, "step-cut-0001",
        body: body(hold, "x", %{"max_completion_tokens" => 60_000})
      )

    [_, executing, consumed] = Holds.events(hold)
    assert consumed.detail["max_output_tokens"] < 60_000
    assert executing.detail["bound_micros"] <= credits(1)
    assert r.charged_micros <= executing.detail["bound_micros"]
    conserved!(account)
  end

  test "a lost response retried with the same step key answers the first charge; another request under that key is refused",
       %{account: account} do
    hold = reserve!(account, "conversation")
    {:ok, first} = step(account, hold, "step-retry-01")
    {:ok, again} = step(account, hold, "step-retry-01")

    assert again.replayed and again.charged_micros == first.charged_micros
    assert again.response == first.response
    assert usage_count(hold) == 1

    assert {:error, :step_key_reused} =
             step(account, hold, "step-retry-01", body: body(hold, "otra pregunta"))

    assert usage_count(hold) == 1
    conserved!(account)
  end

  test "a replay answers the first response itself, created at the same instant, however much later it comes",
       %{account: account} do
    start = StabileoRepo.Clock.utc_now()
    StabileoRepo.Clock.set(start)
    on_exit(fn -> StabileoRepo.Clock.reset() end)
    hold = reserve!(account, "chat")
    {:ok, first} = step(account, hold, "step-replay-time")
    StabileoRepo.Clock.set(DateTime.add(start, 7))
    {:ok, again} = step(account, hold, "step-replay-time")
    assert again.replayed and again.response == first.response
    assert first.response["created"] == DateTime.to_unix(start)
  end

  test "someone else's hold is not found, and nothing is charged to anyone", %{account: account} do
    hold = reserve!(account, "chat")
    other = Factory.insert(:account)
    grant(other, 100)
    assert {:error, :not_found} = step(other, hold, "step-other-01")
    assert {:error, :not_found} = Spend.close(other, hold.id, "cancelled")
    assert usage_count(hold) == 0 and Repo.get!(AiCreditHold, hold.id).status == "open"
  end

  test "the request must be the held operation, on the held model, with no more sheets than priced",
       %{account: account} do
    hold = reserve!(account, "chat")

    assert {:error, {:reservation_mismatch, %{field: "operation", held: "chat"}}} =
             step(account, hold, "step-mismatch-1", operation: "build_building")

    assert {:error, {:reservation_mismatch, %{field: "model"}}} =
             step(account, hold, "step-mismatch-2",
               body: %{body(hold) | "model" => "anthropic/claude-opus-5.5"}
             )

    plan = reserve!(account, "read_plan", %{"sheets" => 2})
    image = %{"type" => "image_url", "image_url" => %{"url" => "data:,"}}

    sheets = fn n ->
      body(plan, [%{"type" => "text", "text" => "hojas"} | List.duplicate(image, n)])
    end

    {:ok, _} = step(account, plan, "sheet-step-1", operation: "read_pdf", body: sheets.(2))
    {:ok, _} = step(account, plan, "sheet-step-2", operation: "read_pdf", body: sheets.(1))

    assert {:error, {:reservation_mismatch, %{field: "sheets", held: 2}}} =
             step(account, plan, "sheet-step-3", operation: "read_pdf", body: sheets.(3))

    assert usage_count(hold) == 0 and usage_count(plan) == 2
    conserved!(account)
  end

  test "the panel's calls keep the operation the AI service names them by: a model build is edit_model under its build_model hold, and a chat hold refuses it before anything is recorded",
       %{account: account} do
    build = reserve!(account, "build_model")
    {:ok, built} = step(account, build, "intent-b:1", operation: "edit_model")
    assert built.charged_micros > 0 and kinds(build) == ["reserved", "executing", "consumed"]

    chat = reserve!(account, "chat")

    assert {:error, {:reservation_mismatch, %{field: "operation", held: "chat"}}} =
             step(account, chat, "intent-c:1", operation: "edit_model")

    assert kinds(chat) == ["reserved"] and usage_count(chat) == 0

    plan = reserve!(account, "read_plan", %{"sheets" => 1})
    {:ok, _} = step(account, plan, "intent-p:1", operation: "read_image")
    {:ok, _} = step(account, plan, "intent-p:2", operation: "edit_model")

    assert {:error, {:reservation_mismatch, %{field: "operation"}}} =
             step(account, plan, "intent-p:3", operation: "chat")

    assert usage_count(plan) == 2
    conserved!(account)
  end

  test "a step whose least answer does not fit what is left never runs", %{account: account} do
    hold = reserve!(account, "chat", %{"tier" => "economico"})
    huge = String.duplicate("a", 80_000)

    assert {:error, :over_reservation} =
             step(account, hold, "step-huge-001", body: body(hold, huge))

    assert kinds(hold) == ["reserved"]
    conserved!(account)
  end

  test "several steps, then completion: settled, the rest released and available again", %{
    account: account
  } do
    hold = reserve!(account, "conversation")

    for n <- 1..4,
        do: {:ok, _} = step(account, hold, "conv-step-#{n}", body: body(hold, "paso #{n}"))

    {:ok, closed} = Spend.close(account, hold.id, "completed")

    assert closed.status == "settled"
    assert usage_count(hold) == 4
    released = Enum.find(Holds.events(hold), &(&1.kind == "released"))
    assert released.micros == closed.reserved_micros - closed.consumed_micros
    {:ok, s} = Spend.summary(account)
    assert s.held_micros == 0 and s.balance_micros == credits(1_000) - closed.consumed_micros
    assert {:ok, ^closed} = Spend.close(account, hold.id, "failed")
    conserved!(account)
  end

  test "a failed step costs nothing and leaves the hold open; a failed or cancelled operation releases everything left",
       %{account: account} do
    hold = reserve!(account, "edit_model")
    {:ok, %{failed: true}} = step(account, hold, "step-fails-01", fail: true)
    assert Repo.get!(AiCreditHold, hold.id).status == "open" and usage_count(hold) == 0
    {:ok, _} = step(account, hold, "step-fails-02")
    {:ok, failed} = Spend.close(account, hold.id, "failed")
    assert failed.status == "failed"

    assert kinds(hold) ==
             [
               "reserved",
               "executing",
               "step_failed",
               "executing",
               "consumed",
               "failed",
               "released"
             ]

    early = reserve!(account, "chat")
    {:ok, cancelled} = Spend.close(account, early.id, "cancelled")
    assert cancelled.status == "cancelled" and cancelled.consumed_micros == 0
    assert kinds(early) == ["reserved", "cancelled", "released"]
    assert {:error, :hold_closed} = step(account, early, "step-after-cancel")
    conserved!(account)
  end

  test "running a held operation end to end, twice, charges it once", %{account: account} do
    hold = reserve!(account, "read_plan", %{"sheets" => 3})
    {:ok, run} = SandboxAi.simulate(account, hold.id)
    assert run.hold.status == "settled" and length(run.steps) == 3
    assert Enum.all?(run.steps, &(not &1.replayed))
    {:ok, again} = SandboxAi.simulate(account, hold.id)
    assert Enum.all?(again.steps, & &1.replayed)
    assert usage_count(hold) == 3
    conserved!(account)
  end

  test "no real provider is ever reached: no AI request is recorded and the real service's key is never read",
       %{account: account} do
    previous = Application.get_env(:stabileo_ai, :api_key)
    Application.put_env(:stabileo_ai, :api_key, nil)
    on_exit(fn -> Application.put_env(:stabileo_ai, :api_key, previous) end)

    hold = reserve!(account, "chat")
    {:ok, _} = step(account, hold, "step-no-real-1")
    assert Repo.aggregate(AiRequest, :count) == 0

    {:ok, _} = StabileoRepo.Features.set_ai_service_enabled(true)

    assert {:error, reason} =
             StabileoAi.Requests.start(account, %{
               "model" => "anthropic/claude-sonnet-5.5",
               "max_completion_tokens" => 100,
               "messages" => [%{"role" => "user", "content" => "hola"}]
             })

    assert reason in [:ai_insufficient_balance, :ai_provider_unavailable]
    assert StabileoAi.Ledger.balance(account.id) == 0
  end

  test "a process cut after charging a step leaves nothing behind; the retry charges it once",
       %{account: account} do
    hold = reserve!(account, "conversation")

    assert_raise RuntimeError, "cut", fn ->
      Repo.transaction(fn ->
        {:ok, _} = step(account, hold, "step-cut-crash")
        raise "cut"
      end)
    end

    assert usage_count(hold) == 0 and kinds(hold) == ["reserved"]
    {:ok, r} = step(account, hold, "step-cut-crash")
    {:ok, again} = step(account, hold, "step-cut-crash")
    assert not r.replayed and again.replayed and usage_count(hold) == 1
    conserved!(account)
  end
end
