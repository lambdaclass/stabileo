defmodule StabileoAi.CreditLotsInvariantsTest do
  @moduledoc """
  Credit lots against a reference model written apart from `StabileoAi.Ledger`: grants of every
  origin with and without an end, spending, refunds taken from one lot, expiry at moments chosen
  at random, in both modes. After every step the database agrees with the model lot by lot, the
  balance is the sum of the ledger, a positive balance is the sum of the open lots, a negative one
  leaves every lot empty, each lot's allocations add up to what it holds, and test credits never
  move live ones. The sequences come from a fixed seed.
  """

  use StabileoRepo.DataCase, async: false

  alias StabileoAi.Ledger
  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.{AiCreditAllocation, AiCreditLot, AiLedgerEntry}

  @sequences 30
  @steps 25
  @t0 ~U[2027-01-01 00:00:00.000000Z]
  @order ~w(subscription promo welcome compensation admin legacy purchase)
  @grant_kind %{
    "subscription" => "subscription_grant",
    "purchase" => "purchase",
    "welcome" => "admin_grant",
    "promo" => "promo_grant",
    "admin" => "admin_grant",
    "compensation" => "compensation"
  }

  setup do
    :rand.seed(:exsss, {2026, 12, 17})
    :ok
  end

  defp model_grant(model, id, origin, amount, expires_at) do
    owed = max(0, -model.balance)
    remaining = max(0, amount - owed)
    lot = %{id: id, origin: origin, remaining: remaining, expires_at: expires_at, n: model.n}
    %{model | balance: model.balance + amount, lots: model.lots ++ [lot], n: model.n + 1}
  end

  defp model_order(lots) do
    rank = @order |> Enum.with_index() |> Map.new()

    Enum.sort_by(lots, fn l ->
      {if(l.expires_at, do: 0, else: 1),
       if(l.expires_at, do: DateTime.to_unix(l.expires_at, :microsecond), else: 0),
       rank[l.origin], l.n}
    end)
  end

  defp model_take(model, amount, first_id \\ nil) do
    open = Enum.filter(model.lots, &(&1.remaining > 0))
    {first, rest} = Enum.split_with(open, &(&1.id == first_id))

    {taken, _} =
      Enum.reduce(first ++ model_order(rest), {%{}, amount}, fn lot, {taken, left} ->
        take = min(lot.remaining, left)
        {Map.put(taken, lot.id, take), left - take}
      end)

    lots = Enum.map(model.lots, &%{&1 | remaining: &1.remaining - Map.get(taken, &1.id, 0)})
    %{model | balance: model.balance - amount, lots: lots}
  end

  defp model_expire(model, now) do
    model.lots
    |> Enum.filter(
      &((&1.remaining > 0 and &1.expires_at) && DateTime.compare(&1.expires_at, now) != :gt)
    )
    |> Enum.reduce(model, fn lot, model -> model_take(model, lot.remaining, lot.id) end)
  end

  defp tx(fun) do
    {:ok, result} = Repo.transaction(fun)
    result
  end

  defp step(account, :grant, %{mode: mode} = state) do
    origin = Enum.random(Map.keys(@grant_kind))
    amount = Enum.random([1, 9_999, 10_000, 500_000, 10_000_000])

    expires_at =
      Enum.random([nil, DateTime.add(state.now, Enum.random([1, 3_600, 86_400, 30 * 86_400]))])

    entry =
      tx(fn ->
        balance = Ledger.lock(account.id, mode)
        lot = %{origin: origin, expires_at: expires_at}
        {:ok, entry, _} = Ledger.post(balance, @grant_kind[origin], amount, %{lot: lot})
        entry
      end)

    lot = Repo.get_by!(AiCreditLot, ledger_entry_id: entry.id)
    update_in(state.models[mode], &model_grant(&1, lot.id, origin, amount, expires_at))
  end

  defp step(account, :spend, %{mode: mode} = state) do
    amount = Enum.random([1, 5_000, 10_000, 750_000, 3_000_000])

    tx(fn ->
      {:ok, _, _} = account.id |> Ledger.lock(mode) |> Ledger.post("usage", -amount)
    end)

    update_in(state.models[mode], &model_take(&1, amount))
  end

  defp step(account, :refund_lot, %{mode: mode} = state) do
    case Enum.filter(state.models[mode].lots, &(&1.origin in ["purchase", "subscription"])) do
      [] ->
        state

      lots ->
        lot = Enum.random(lots)
        amount = Enum.random([1, 5_000, 2_000_000])

        tx(fn ->
          {:ok, _, _} =
            account.id
            |> Ledger.lock(mode)
            |> Ledger.post("refund", -amount, %{from_lot_id: lot.id})
        end)

        update_in(state.models[mode], &model_take(&1, amount, lot.id))
    end
  end

  defp step(account, :expire, %{mode: mode} = state) do
    now = DateTime.add(state.now, Enum.random([0, 1, 3_600, 86_400, 40 * 86_400]))
    tx(fn -> {:ok, _} = account.id |> Ledger.lock(mode) |> Ledger.expire_due(now) end)

    %{state | now: now}
    |> update_in([:models, mode], &model_expire(&1, now))
  end

  defp step(_account, :switch_mode, state),
    do: %{state | mode: if(state.mode == "live", do: "test", else: "live")}

  defp check(account, state) do
    for mode <- ["live", "test"] do
      model = state.models[mode]

      entries =
        Repo.all(from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.mode == ^mode))

      assert Enum.reduce(entries, 0, &(&1.amount_micros + &2)) == model.balance
      assert Ledger.balance(account.id, mode) == model.balance

      lots =
        Repo.all(from(l in AiCreditLot, where: l.account_id == ^account.id and l.mode == ^mode))

      db = Map.new(lots, &{&1.id, &1.remaining_micros})
      assert db == Map.new(model.lots, &{&1.id, &1.remaining})

      open = lots |> Enum.map(& &1.remaining_micros) |> Enum.sum()
      if model.balance >= 0, do: assert(open == model.balance), else: assert(open == 0)

      for lot <- lots do
        allocated =
          Repo.one(
            from(a in AiCreditAllocation,
              where: a.lot_id == ^lot.id,
              select: coalesce(sum(a.amount_micros), 0)
            )
          )

        assert Decimal.to_integer(Decimal.new(allocated)) == lot.remaining_micros
        assert lot.remaining_micros >= 0 and lot.remaining_micros <= lot.granted_micros
      end
    end
  end

  test "lots, spending order, refunds and expiry agree with the reference model in both modes" do
    ops = [:grant, :grant, :spend, :spend, :refund_lot, :expire, :switch_mode]

    for _ <- 1..@sequences do
      account = Factory.insert(:account)
      empty = %{balance: 0, lots: [], n: 0}
      initial = %{mode: "live", now: @t0, models: %{"live" => empty, "test" => empty}}

      Enum.reduce(1..@steps, initial, fn _, state ->
        state = step(account, Enum.random(ops), state)
        check(account, state)
        state
      end)
    end
  end

  test "a balance from before lots existed becomes one legacy lot, once" do
    account = Factory.insert(:account)

    Repo.insert!(%StabileoRepo.Schemas.AiBalance{account_id: account.id, balance_micros: 700_000})

    tx(fn -> Ledger.lock(account.id) end)
    tx(fn -> Ledger.lock(account.id) end)

    assert [%AiCreditLot{origin: "legacy", granted_micros: 700_000, remaining_micros: 700_000}] =
             Repo.all(from(l in AiCreditLot, where: l.account_id == ^account.id))

    tx(fn -> {:ok, _, _} = account.id |> Ledger.lock() |> Ledger.post("usage", -200_000) end)
    assert Repo.get_by!(AiCreditLot, account_id: account.id).remaining_micros == 500_000
  end

  test "a lot that ran out while a request started before then streams is kept for that request" do
    account = Factory.insert(:account)
    ends = DateTime.add(DateTime.utc_now(), -60)

    tx(fn ->
      balance = Ledger.lock(account.id)

      {:ok, _, _} =
        Ledger.post(balance, "subscription_grant", 1_000_000, %{lot: %{expires_at: ends}})
    end)

    started_at = DateTime.add(ends, -120) |> DateTime.truncate(:second)

    request =
      Repo.insert!(%StabileoRepo.Schemas.AiRequest{
        account_id: account.id,
        provider: "openrouter",
        model: "anthropic/claude-opus-5.5",
        inserted_at: started_at,
        updated_at: started_at
      })

    tx(fn -> {:ok, _} = account.id |> Ledger.lock() |> Ledger.expire_due() end)
    assert Ledger.balance(account.id) == 1_000_000

    Repo.update!(
      Ecto.Changeset.change(request,
        status: "completed",
        finished_at: DateTime.utc_now() |> DateTime.truncate(:second)
      )
    )

    tx(fn -> {:ok, _} = account.id |> Ledger.lock() |> Ledger.expire_due() end)
    assert Ledger.balance(account.id) == 0

    assert [%AiLedgerEntry{amount_micros: -1_000_000}] =
             Repo.all(
               from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == "expiry")
             )
  end

  test "test credits are never what the live balance or a live request reads" do
    account = Factory.insert(:account)

    tx(fn ->
      {:ok, _, _} = account.id |> Ledger.lock("test") |> Ledger.post("purchase", 50_000_000)
    end)

    assert Ledger.balance(account.id, "test") == 50_000_000
    assert Ledger.balance(account.id) == 0
    {:ok, _} = StabileoRepo.Features.set_ai_service_enabled(true)

    assert {:error, :ai_insufficient_balance} =
             StabileoAi.Requests.start(account, %{
               "model" => "anthropic/claude-opus-5.5",
               "max_completion_tokens" => 100,
               "messages" => [%{"role" => "user", "content" => "hi"}]
             })
  end
end
