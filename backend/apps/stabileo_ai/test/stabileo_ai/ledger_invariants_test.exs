defmodule StabileoAi.LedgerInvariantsTest do
  @moduledoc """
  The balance's rules under any order of what can happen to an account: grants, answers that report
  their cost, answers cut with or without a generation id whose cost comes later, twice or never,
  and requests let go while they stream. After every step the balance is the sum of the ledger, a
  request has at most one usage entry and it is what the request was charged, the charge is the
  cost plus the markup, and a request starts only with balance above zero. The sequences come from
  a fixed seed.
  """

  use StabileoRepo.DataCase, async: false
  use Oban.Testing, repo: StabileoRepo.Repo

  import ExUnit.CaptureLog

  alias StabileoAi.{Ledger, Pricing, Requests}
  alias StabileoRepo.{Factory, Features}
  alias StabileoRepo.Schemas.{AiBalance, AiLedgerEntry, AiRequest}

  @sequences 40
  @steps 14
  @params %{
    "model" => "anthropic/claude-opus-5.5",
    "max_completion_tokens" => 1_000,
    "messages" => [%{"role" => "user", "content" => "hello"}]
  }

  setup do
    {:ok, _} = Features.set_ai_service_enabled(true)
    :rand.seed(:exsss, {2026, 12, 16})
    :ok
  end

  defp usage(cost),
    do:
      {:ok,
       %{
         cost_micros: cost,
         input_tokens: 10,
         cached_input_tokens: 0,
         cache_write_tokens: 0,
         output_tokens: 5,
         provider_request_id: "gen-#{System.unique_integer([:positive])}"
       }}

  defp report(cost),
    do: %{cost_micros: cost, input_tokens: 10, cached_input_tokens: 0, output_tokens: 5}

  defp grant(account, micros) do
    Repo.transaction(fn ->
      {:ok, _entry, _balance} = account.id |> Ledger.lock() |> Ledger.post("admin_grant", micros)
    end)
  end

  defp cost, do: Enum.random([0, 1, 999, 4_000, 14_000, 250_000, 2_000_000])

  defp step(account, :grant, state),
    do: tap(state, fn _ -> grant(account, Enum.random([1, 50_000, 1_000_000])) end)

  defp step(account, :reported, state) do
    with_started(account, state, fn request ->
      {:ok, _} = Requests.finish(request, "completed", usage(cost()), 5)
      state
    end)
  end

  defp step(account, :cut, state) do
    with_started(account, state, fn request ->
      id = "gen-#{System.unique_integer([:positive])}"
      capture_log(fn -> {:ok, _} = Requests.finish_cut(request, "failed", id, 5) end)
      Map.update!(state, :pending, &[request.id | &1])
    end)
  end

  defp step(account, :cut_without_id, state) do
    with_started(account, state, fn request ->
      capture_log(fn -> {:ok, _} = Requests.finish_cut(request, "cancelled", nil, 5) end)
      state
    end)
  end

  defp step(account, :release, state) do
    with_started(account, state, fn request ->
      :ok = Requests.note_generation(request, "gen-#{System.unique_integer([:positive])}")
      capture_log(fn -> {:ok, 1} = Requests.release(account.id) end)
      Map.update!(state, :pending, &[request.id | &1])
    end)
  end

  defp step(account, :release_then_finish, state) do
    with_started(account, state, fn request ->
      :ok = Requests.note_generation(request, "gen-#{System.unique_integer([:positive])}")
      capture_log(fn -> {:ok, 1} = Requests.release(account.id) end)
      race(request, :rand.uniform() < 0.5)
      state
    end)
  end

  defp step(_account, :late_cost, %{pending: []} = state), do: state

  defp step(_account, :late_cost, state) do
    id = Enum.random(state.pending)
    {:ok, _} = Requests.charge_generation(id, report(cost()))
    if :rand.uniform() < 0.5, do: {:ok, _} = Requests.charge_generation(id, report(cost()))
    state
  end

  defp step(_account, :lost_cost, %{pending: []} = state), do: state

  defp step(_account, :lost_cost, state) do
    {:ok, _} = Requests.cost_missing(Enum.random(state.pending))
    state
  end

  # The job charging the generation and the process still streaming it, in either order.
  defp race(request, job_first?) do
    late = fn -> {:ok, _} = Requests.charge_generation(request.id, report(cost())) end

    done = fn ->
      capture_log(fn -> Requests.finish(request, "completed", usage(cost()), 5) end)
    end

    if job_first?, do: Enum.each([late, done], & &1.()), else: Enum.each([done, late], & &1.())
  end

  defp with_started(account, state, fun) do
    before = Ledger.balance(account.id)

    case Requests.start(account, @params) do
      {:ok, started} ->
        assert before > 0, "a request started at a balance of #{before}"
        fun.(started.request)

      {:error, reason} when reason in [:ai_insufficient_balance, :ai_request_in_flight] ->
        state
    end
  end

  defp check(account) do
    entries = Repo.all(from(e in AiLedgerEntry, where: e.account_id == ^account.id))
    balance = Repo.get_by(AiBalance, account_id: account.id)
    sum = Enum.reduce(entries, 0, &(&1.amount_micros + &2))

    assert Ledger.balance(account.id) == sum
    if balance, do: assert(balance.balance_micros == sum)

    usage = Enum.filter(entries, &(&1.kind == "usage"))
    by_request = Enum.group_by(usage, & &1.ai_request_id)
    assert Enum.all?(by_request, fn {_id, list} -> length(list) == 1 end)

    for request <- Repo.all(from(r in AiRequest, where: r.account_id == ^account.id)) do
      charged =
        by_request |> Map.get(request.id, []) |> Enum.map(&(-&1.amount_micros)) |> Enum.sum()

      assert charged == request.charged_micros
      assert request.charged_micros >= 0

      if request.cost_status in ["reported", "fetched"],
        do:
          assert(
            request.charged_micros ==
              Pricing.charge(request.provider_cost_micros, Features.ai_markup_percent())
          )

      if request.cost_status in ["pending", "missing"], do: assert(request.charged_micros == 0)
    end
  end

  test "the balance keeps its rules under any order of grants, answers, cuts, late costs and releases" do
    ops = [
      :grant,
      :reported,
      :reported,
      :cut,
      :cut_without_id,
      :release,
      :release_then_finish,
      :late_cost,
      :late_cost,
      :lost_cost
    ]

    for _ <- 1..@sequences do
      account = Factory.insert(:account)
      {:ok, _} = Features.set_ai_markup_percent(Enum.random([0, 20, 50, 100]))
      grant(account, Enum.random([1, 10_000, 1_000_000]))

      Enum.reduce(1..@steps, %{pending: []}, fn _, state ->
        op = Enum.random(ops)
        state = step(account, op, state)
        check(account)
        state
      end)
    end
  end
end
