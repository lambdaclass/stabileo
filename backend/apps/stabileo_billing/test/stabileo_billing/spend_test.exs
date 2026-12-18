defmodule StabileoBilling.SpendTest do
  @moduledoc "Estimates, confirmation, limits, held credits, double clicks and the history, in the sandbox."

  use StabileoBilling.DataCase, async: false

  alias StabileoAi.Ledger
  alias StabileoBilling.{Estimates, Spend}
  alias StabileoRepo.Clock
  alias StabileoRepo.Schemas.{AiCreditHold, AiLedgerEntry}

  setup do
    account = Factory.insert(:account)
    grant(account, 1_000)
    {:ok, account: account}
  end

  defp grant(account, n) do
    {:ok, _} =
      Repo.transaction(fn ->
        {:ok, _, b} =
          Ledger.post(Ledger.lock(account.id, "test"), "purchase", credits(n), %{
            source: "test",
            lot: %{origin: "purchase"}
          })

        b
      end)
  end

  defp key, do: "click-key-" <> Integer.to_string(System.unique_integer([:positive]))

  defp reserve(account, op, n, extra \\ %{}),
    do:
      Spend.reserve(
        account,
        Map.merge(%{"operation" => op, "credits" => n, "idempotency_key" => key()}, extra)
      )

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

    test "against the account: a large plan reading needs confirmation and does not fit; the one-sheet alternative does",
         %{account: account} do
      {:ok, big} = Spend.estimate(account, %{"operation" => "read_plan", "sheets" => 20})
      assert big.needs_confirmation and not big.fits and big.blocked_by == "available"
      {:ok, one} = Spend.estimate(account, %{"operation" => "read_plan"})
      assert one.fits and not one.needs_confirmation
    end
  end

  describe "reserving" do
    test "above the confirmation threshold it asks first; confirmed, it holds the credits", %{
      account: account
    } do
      assert {:error, {:confirmation_required, %{credits_micros: c}}} =
               reserve(account, "build_model", 150)

      assert c == credits(150)

      assert {:ok, %AiCreditHold{reserved_micros: r}} =
               reserve(account, "build_model", 150, %{"confirmed" => true})

      assert r == credits(150)
      s = Spend.summary(account)

      assert s.held_micros == credits(150) and s.available_micros == credits(850) and
               s.balance_micros == credits(1_000)
    end

    test "a double click or a retry with the same key answers the same hold; concurrent ones make one",
         %{account: account} do
      k = key()

      {:ok, a} =
        Spend.reserve(account, %{"operation" => "chat", "credits" => 10, "idempotency_key" => k})

      {:ok, b} =
        Spend.reserve(account, %{"operation" => "chat", "credits" => 10, "idempotency_key" => k})

      assert a.id == b.id

      k2 = key()
      parent = self()

      1..5
      |> Enum.map(fn _ ->
        Task.async(fn ->
          Ecto.Adapters.SQL.Sandbox.allow(Repo, parent, self())

          Spend.reserve(account, %{
            "operation" => "chat",
            "credits" => 10,
            "idempotency_key" => k2
          })
        end)
      end)
      |> Enum.map(&Task.await/1)
      |> then(&assert(Enum.map(&1, fn {:ok, h} -> h.id end) |> Enum.uniq() |> length() == 1))

      assert Spend.summary(account).held_micros == credits(20)
    end

    test "over what is available it is refused with alternatives, and nothing is held", %{
      account: account
    } do
      assert {:error, {:spend_refused, %{reason: "available", alternatives: [_ | _]}}} =
               reserve(account, "engineering_review", 1_500, %{"confirmed" => true})

      assert Repo.aggregate(AiCreditHold, :count) == 0
    end

    test "the account's own limits: per operation and per month, with warnings near and at the cap",
         %{account: account} do
      {:ok, _} =
        Spend.set_limits(account, %{
          "per_operation_cap_credits" => 50,
          "monthly_cap_credits" => 100,
          "confirm_above_credits" => 500
        })

      assert {:error, {:spend_refused, %{reason: "per_operation_cap"}}} =
               reserve(account, "chat", 60)

      {:ok, h} = reserve(account, "chat", 45)
      {:ok, _} = Spend.consume(account, h.id, %{"credits" => 45, "step_key" => "step-a-0001"})
      {:ok, h2} = reserve(account, "chat", 40)
      {:ok, _} = Spend.consume(account, h2.id, %{"credits" => 40, "step_key" => "step-a-0002"})
      assert Enum.any?(Spend.summary(account).warnings, &(&1.kind == "monthly_cap_near"))
      assert {:error, {:spend_refused, %{reason: "monthly_cap"}}} = reserve(account, "chat", 20)
    end
  end

  describe "consuming and releasing" do
    test "a step charges once, never past what was held; the rest is released and is available again",
         %{account: account} do
      {:ok, h} = reserve(account, "conversation", 80)
      {:ok, h} = Spend.consume(account, h.id, %{"credits" => 30, "step_key" => "step-0001"})
      {:ok, h} = Spend.consume(account, h.id, %{"credits" => 30, "step_key" => "step-0001"})
      assert h.consumed_micros == credits(30)

      assert {:error, :over_reservation} =
               Spend.consume(account, h.id, %{"credits" => 60, "step_key" => "step-0002"})

      {:ok, h} = Spend.release(account, h.id)
      assert h.status == "released"
      s = Spend.summary(account)

      assert s.balance_micros == credits(970) and s.held_micros == 0 and
               s.available_micros == credits(970)

      assert {:error, :hold_closed} =
               Spend.consume(account, h.id, %{"credits" => 5, "step_key" => "step-0003"})
    end

    test "a hold that runs out frees its credits", %{account: account} do
      {:ok, h} = reserve(account, "chat", 20)
      Clock.set(DateTime.add(DateTime.utc_now(), 31 * 60))
      assert Spend.summary(account).held_micros == 0
      assert Repo.get!(AiCreditHold, h.id).status == "expired"

      assert {:error, :hold_closed} =
               Spend.consume(account, h.id, %{"credits" => 5, "step_key" => "late-0001"})
    end

    test "someone else's hold is not found", %{account: account} do
      {:ok, h} = reserve(account, "chat", 10)
      other = Factory.insert(:account)
      assert {:error, :not_found} = Spend.release(other, h.id)
    end
  end

  test "the history names each movement: granted, reserved, consumed, released, expired", %{
    account: account
  } do
    {:ok, h} = reserve(account, "chat", 20)
    {:ok, _} = Spend.consume(account, h.id, %{"credits" => 5, "step_key" => "h-000001"})
    {:ok, _} = Spend.release(account, h.id)
    {:ok, _} = reserve(account, "chat", 10)
    Clock.set(DateTime.add(DateTime.utc_now(), 31 * 60))
    _ = Spend.summary(account)

    categories = account |> Spend.history() |> Enum.map(& &1.category) |> Enum.frequencies()

    assert categories == %{
             "granted" => 1,
             "reserved" => 2,
             "consumed" => 1,
             "released" => 1,
             "expired" => 1
           }

    consumed = Enum.find(Spend.history(account), &(&1.category == "consumed"))
    assert consumed.operation == "chat" and consumed.micros == -credits(5)
    assert Repo.aggregate(from(e in AiLedgerEntry, where: e.kind == "usage"), :count) == 1
  end

  test "nothing here touches a live balance", %{account: account} do
    {:ok, h} = reserve(account, "chat", 20)
    {:ok, _} = Spend.consume(account, h.id, %{"credits" => 20, "step_key" => "live-0001"})
    assert Ledger.balance(account.id, "live") == 0
    assert Repo.aggregate(from(e in AiLedgerEntry, where: e.mode == "live"), :count) == 0
  end
end
