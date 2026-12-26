defmodule StabileoBilling.SpendTest do
  @moduledoc """
  Quotes, confirmation, limits, idempotency and concurrency of reservations, in the sandbox. The
  server prices every operation; estimates and reservations judge amounts the same way.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.SpendHelpers, except: [credits: 1]

  alias StabileoBilling.{Estimates, Spend}
  alias StabileoRepo.Clock
  alias StabileoRepo.Schemas.{AiCreditHold, AiSpendQuote}

  setup do
    account = Factory.insert(:account)
    grant(account, 1_000)
    {:ok, account: account}
  end

  describe "estimates" do
    test "with no measured requests they come from the assumed table and say so; cheaper alternatives come sorted" do
      {:ok, e} = Estimates.estimate(%{"operation" => "build_model"})
      assert e.source == "assumed"
      assert e.p50_micros == round(130.9 * 10_000) and e.p95_micros == round(238.9 * 10_000)
      assert [%{kind: "tier", tier: "economico"} | _] = e.alternatives

      assert Enum.map(e.alternatives, & &1.p95_micros) ==
               Enum.sort(Enum.map(e.alternatives, & &1.p95_micros))
    end

    test "a plan reading scales with its sheets and offers reading one sheet" do
      {:ok, one} = Estimates.estimate(%{"operation" => "read_plan"})
      {:ok, twelve} = Estimates.estimate(%{"operation" => "read_plan", "sheets" => 12})
      assert twelve.p50_micros == one.p50_micros * 12

      assert Enum.any?(
               twelve.alternatives,
               &(&1.kind == "one_sheet" and &1.p50_micros == one.p50_micros)
             )
    end

    test "an unknown operation, tier or sheet count is a validation error" do
      assert {:error, {:validation, %{"operation" => _}}} =
               Estimates.estimate(%{"operation" => "anything"})

      assert {:error, {:validation, %{"tier" => _}}} =
               Estimates.estimate(%{"operation" => "chat", "tier" => "cheap"})

      assert {:error, {:validation, %{"sheets" => _}}} =
               Estimates.estimate(%{"operation" => "read_plan", "sheets" => 0})
    end

    test "against the account: a large plan reading needs confirmation and does not fit; one sheet does",
         %{account: account} do
      big = quote!(account, "read_plan", %{"sheets" => 20})
      assert big.needs_confirmation and not big.fits and big.blocked_by == "available"
      one = quote!(account, "read_plan")
      assert one.fits and not one.needs_confirmation
    end

    test "each estimate is stored as a quote at the server's price, in whole credits rounded up",
         %{account: account} do
      e = quote!(account, "chat")
      assert e.p95_micros == 98_000 and e.micros == credits(10)
      cheap = quote!(account, "chat", %{"tier" => "economico"})
      assert cheap.p95_micros == 9_800 and cheap.micros == credits(1)
      plan = quote!(account, "read_plan", %{"tier" => "economico", "sheets" => 3})
      assert plan.micros == Spend.rounded(plan.p95_micros) and plan.micros == credits(21)

      stored = Repo.get!(AiSpendQuote, e.quote_id)

      assert {stored.account_id, stored.mode, stored.operation, stored.tier, stored.model,
              stored.micros} ==
               {account.id, "test", "chat", "intermedio", "anthropic/claude-sonnet-5.5",
                credits(10)}

      assert DateTime.diff(stored.expires_at, Clock.utc_now()) in 899..900
    end
  end

  describe "reserving from a quote" do
    test "above the confirmation threshold it asks for that quote; confirmed, it holds the server's figure",
         %{account: account} do
      q = quote!(account, "build_model")
      assert q.needs_confirmation and q.micros == credits(239)

      assert {:error, {:confirmation_required, %{quote_id: id, credits_micros: c}}} =
               reserve(account, q)

      assert id == q.quote_id and c == credits(239)

      assert {:ok, %AiCreditHold{} = hold} = reserve(account, q, confirm: true)

      assert {hold.reserved_micros, hold.operation, hold.tier, hold.model, hold.quote_id} ==
               {credits(239), "build_model", "intermedio", "anthropic/claude-sonnet-5.5",
                q.quote_id}

      s = Spend.summary(account)

      assert {s.held_micros, s.available_micros, s.balance_micros} ==
               {credits(239), credits(761), credits(1_000)}

      conserved!(account)
    end

    test "a confirmation names one quote: given for a cheap one it does not cover a dearer one",
         %{account: account} do
      cheap = quote!(account, "chat")
      dear = quote!(account, "build_model")

      assert {:error, {:confirmation_required, _}} =
               Spend.reserve(account, %{
                 "quote_id" => dear.quote_id,
                 "idempotency_key" => key(),
                 "confirm" => cheap.quote_id
               })

      assert {:error, {:confirmation_required, _}} =
               Spend.reserve(account, %{
                 "quote_id" => dear.quote_id,
                 "idempotency_key" => key(),
                 "confirm" => true
               })

      assert Repo.aggregate(AiCreditHold, :count) == 0
    end

    test "an amount sent by the browser is ignored; without a quote there is nothing to reserve",
         %{account: account} do
      q = quote!(account, "chat")

      {:ok, hold} =
        Spend.reserve(account, %{
          "quote_id" => q.quote_id,
          "idempotency_key" => key(),
          "credits" => 1,
          "operation" => "build_model"
        })

      assert {hold.reserved_micros, hold.operation} == {credits(10), "chat"}

      assert {:error, {:validation, %{"quote_id" => _}}} =
               Spend.reserve(account, %{
                 "credits" => 10,
                 "operation" => "chat",
                 "idempotency_key" => key()
               })
    end

    test "a quote is used once, by its own account, before it expires", %{account: account} do
      q = quote!(account, "chat")
      {:ok, _} = reserve(account, q)
      assert {:error, :quote_used} = reserve(account, q)

      other = Factory.insert(:account)
      grant(other, 100)
      assert {:error, :quote_not_found} = reserve(other, quote!(account, "chat"))

      late = quote!(account, "chat")
      Clock.set(DateTime.add(DateTime.utc_now(), 15 * 60 + 1))
      assert {:error, :quote_expired} = reserve(account, late)
    end

    test "a quote whose price changed since is stale and must be asked again", %{account: account} do
      q = quote!(account, "chat")

      Repo.update_all(from(x in AiSpendQuote, where: x.id == ^q.quote_id),
        set: [micros: credits(5)]
      )

      assert {:error, {:quote_stale, %{quoted_micros: quoted, current_micros: current}}} =
               reserve(account, q)

      assert {quoted, current} == {credits(5), credits(10)}
      assert Repo.aggregate(AiCreditHold, :count) == 0
    end
  end

  describe "idempotency" do
    test "a double click, a retry or five concurrent calls with one key and one quote make one hold",
         %{account: account} do
      q = quote!(account, "chat")
      k = key()
      {:ok, a} = reserve(account, q, key: k)
      {:ok, b} = reserve(account, q, key: k)
      assert a.id == b.id

      q2 = quote!(account, "chat")
      k2 = key()
      parent = self()

      ids =
        1..5
        |> Enum.map(fn _ ->
          Task.async(fn ->
            Ecto.Adapters.SQL.Sandbox.allow(Repo, parent, self())
            reserve(account, q2, key: k2)
          end)
        end)
        |> Enum.map(&Task.await/1)
        |> Enum.map(fn {:ok, h} -> h.id end)
        |> Enum.uniq()

      assert length(ids) == 1
      assert Spend.summary(account).held_micros == credits(20)
      conserved!(account)
    end

    test "the same key for another operation or amount is refused with what the key holds",
         %{account: account} do
      k = key()
      {:ok, held} = reserve(account, quote!(account, "chat"), key: k)

      assert {:error,
              {:idempotency_key_reused, %{hold_id: id, operation: "chat", status: "open"}}} =
               reserve(account, quote!(account, "edit_model"), key: k)

      assert id == held.id
      assert Repo.aggregate(AiCreditHold, :count) == 1
    end

    test "a key whose hold was closed answers that hold for the same quote and refuses a new one",
         %{account: account} do
      k = key()
      q = quote!(account, "chat")
      {:ok, hold} = reserve(account, q, key: k)
      {:ok, closed} = Spend.close(account, hold.id, "cancelled")
      assert closed.status == "cancelled"

      assert {:ok, again} = reserve(account, q, key: k)
      assert again.id == hold.id and again.status == "cancelled"
      assert Spend.summary(account).held_micros == 0

      assert {:error, {:idempotency_key_reused, %{status: "cancelled"}}} =
               reserve(account, quote!(account, "chat"), key: k)

      expiring = key()
      {:ok, _} = reserve(account, quote!(account, "chat"), key: expiring)
      Clock.set(DateTime.add(DateTime.utc_now(), 31 * 60))

      assert {:error, {:idempotency_key_reused, %{status: "expired"}}} =
               reserve(account, quote!(account, "chat"), key: expiring)

      conserved!(account)
    end
  end

  describe "limits, judged the same way by estimates and reservations" do
    test "per operation: a quote over the cap is blocked and its reservation refused; exactly at it fits",
         %{account: account} do
      {:ok, _} =
        Spend.set_limits(account, %{
          "per_operation_cap_credits" => 10,
          "confirm_above_credits" => 500
        })

      at_cap = quote!(account, "chat")
      assert at_cap.fits
      assert {:ok, _} = reserve(account, at_cap)

      over = quote!(account, "edit_model")
      assert over.blocked_by == "per_operation_cap"

      assert {:error, {:spend_refused, %{reason: "per_operation_cap", alternatives: alts}}} =
               reserve(account, over)

      assert Enum.any?(alts, &(&1.kind == "tier"))
    end

    test "the month counts what was spent and what open holds keep; exactly at the cap fits",
         %{account: account} do
      {:ok, _} = Spend.set_limits(account, %{"monthly_cap_credits" => 30})
      {:ok, _} = reserve(account, quote!(account, "chat"))
      {:ok, _} = reserve(account, quote!(account, "chat"))

      third = quote!(account, "chat")
      assert third.fits
      assert Spend.summary(account).committed_month_micros == credits(20)
      assert {:ok, _} = reserve(account, third)

      fourth = quote!(account, "chat")
      assert fourth.blocked_by == "monthly_cap"
      assert {:error, {:spend_refused, %{reason: "monthly_cap"}}} = reserve(account, fourth)
      assert Enum.any?(Spend.summary(account).warnings, &(&1.kind == "monthly_cap_reached"))
    end

    test "what is available: exactly enough fits, one credit short does not", %{account: _} do
      account = Factory.insert(:account)
      grant(account, 10)
      exact = quote!(account, "chat")
      assert exact.fits
      {:ok, _} = reserve(account, exact)
      short = quote!(account, "chat", %{"tier" => "economico"})
      assert short.blocked_by == "available"
      assert {:error, {:spend_refused, %{reason: "available"}}} = reserve(account, short)
    end

    test "confirmation is asked strictly above the threshold, on the rounded price", %{
      account: account
    } do
      {:ok, _} = Spend.set_limits(account, %{"confirm_above_credits" => 10})
      refute quote!(account, "chat").needs_confirmation
      {:ok, _} = Spend.set_limits(account, %{"confirm_above_credits" => 9})
      q = quote!(account, "chat")
      assert q.needs_confirmation
      assert {:error, {:confirmation_required, _}} = reserve(account, q)
    end

    test "concurrent reservations never set aside more than is available", %{account: _} do
      account = Factory.insert(:account)
      grant(account, 100)
      quotes = for _ <- 1..12, do: quote!(account, "chat")
      parent = self()

      results =
        quotes
        |> Enum.map(fn q ->
          Task.async(fn ->
            Ecto.Adapters.SQL.Sandbox.allow(Repo, parent, self())
            reserve(account, q)
          end)
        end)
        |> Enum.map(&Task.await(&1, 15_000))

      assert Enum.count(results, &match?({:ok, _}, &1)) == 10

      assert Enum.all?(
               results -- Enum.filter(results, &match?({:ok, _}, &1)),
               &match?({:error, {:spend_refused, %{reason: "available"}}}, &1)
             )

      assert Spend.summary(account).held_micros == credits(100)
      conserved!(account)
    end

    test "concurrent reservations never pass the monthly cap", %{account: account} do
      {:ok, _} = Spend.set_limits(account, %{"monthly_cap_credits" => 50})
      quotes = for _ <- 1..8, do: quote!(account, "chat")
      parent = self()

      ok =
        quotes
        |> Enum.map(fn q ->
          Task.async(fn ->
            Ecto.Adapters.SQL.Sandbox.allow(Repo, parent, self())
            reserve(account, q)
          end)
        end)
        |> Enum.map(&Task.await(&1, 15_000))
        |> Enum.count(&match?({:ok, _}, &1))

      assert ok == 5
      assert Spend.summary(account).committed_month_micros == credits(50)
    end
  end

  test "nothing here touches a live balance", %{account: account} do
    hold = reserve!(account, "chat")
    {:ok, _} = step(account, hold, "live-check-0001")
    {:ok, _} = Spend.close(account, hold.id)
    assert StabileoAi.Ledger.balance(account.id, "live") == 0

    assert Repo.aggregate(
             from(e in StabileoRepo.Schemas.AiLedgerEntry, where: e.mode == "live"),
             :count
           ) ==
             0
  end
end
