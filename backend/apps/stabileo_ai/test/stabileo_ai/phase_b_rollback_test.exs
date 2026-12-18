defmodule StabileoAi.PhaseBRollbackTest do
  @moduledoc """
  Phase B of the credit migrations drops the unique index on `ai_balances.account_id`, so a test
  balance can sit next to a live one. Rolling it back has to bring that index back, so it deletes
  every test-mode balance, entry, lot, allocation and waiting grant, and keeps live data exactly as
  it was. Its own database, as in `UpgradeFromPreviousSchemaTest`.
  """

  use StabileoAi.MigrationCase, async: false

  alias StabileoAi.Ledger

  alias StabileoRepo.Schemas.{
    AiBalance,
    AiCreditAllocation,
    AiCreditLot,
    AiLedgerEntry,
    AiScheduledGrant
  }

  @moduletag timeout: 300_000
  @phase_b 20_261_218_012_615

  test "a test balance exists only after phase B, and rolling B back deletes all sandbox credit history and nothing live" do
    migrate(:up, to: @phase_b - 1)
    live = account()
    old_balance(live, 3_000_000)
    old_entry(live, "admin_grant", 3_000_000, 3_000_000, %{note: "support"})

    assert_raise ArgumentError, ~r/phase B/, fn ->
      Repo.transaction(fn -> Ledger.lock(live, "test") end)
    end

    migrate(:up, all: true)
    refute MapSet.member?(indexes("ai_balances"), "ai_balances_account_id_index")

    {:ok, _} =
      Repo.transaction(fn ->
        balance = Ledger.lock(live, "test")

        {:ok, _entry, balance} =
          Ledger.post(balance, "purchase", 5_000_000, %{
            source: "billing:simulated",
            external_id: "txn_t",
            lot: %{origin: "purchase"}
          })

        {:ok, _entry, _} = Ledger.post(balance, "usage", -1_000_000, %{source: "test"})

        {:ok, :scheduled, _} =
          Ledger.grant_from(
            balance,
            "subscription_grant",
            2_000_000,
            DateTime.add(DateTime.utc_now(), 86_400),
            %{
              source: "billing:simulated",
              external_id: "txn_future",
              lot: %{
                origin: "subscription",
                source_type: "billing_subscription_period",
                source_id: "simulated:sub:1:2"
              }
            }
          )
      end)

    assert Ledger.balance(live, "test") == 4_000_000

    live_before =
      Repo.all(
        from(e in AiLedgerEntry,
          where: e.mode == "live",
          order_by: e.id,
          select: {e.id, e.amount_micros}
        )
      )

    migrate(:down, to: @phase_b)

    assert MapSet.member?(indexes("ai_balances"), "ai_balances_account_id_index")
    assert Repo.aggregate(from(b in AiBalance, where: b.mode == "test"), :count) == 0
    assert Repo.aggregate(from(e in AiLedgerEntry, where: e.mode == "test"), :count) == 0
    assert Repo.aggregate(from(l in AiCreditLot, where: l.mode == "test"), :count) == 0
    assert Repo.aggregate(from(g in AiScheduledGrant, where: g.mode == "test"), :count) == 0

    assert Repo.aggregate(AiCreditAllocation, :count) ==
             Repo.aggregate(
               from(a in AiCreditAllocation, join: l in assoc(a, :lot), where: l.mode == "live"),
               :count
             )

    assert Ledger.balance(live, "live") == 3_000_000

    assert Repo.all(
             from(e in AiLedgerEntry,
               where: e.mode == "live",
               order_by: e.id,
               select: {e.id, e.amount_micros}
             )
           ) == live_before
  end
end
