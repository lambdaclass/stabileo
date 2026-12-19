defmodule StabileoBilling.ModeResetTest do
  @moduledoc """
  After the second credit migration is rolled back and applied again, the sandbox's earlier
  billing records stay as history: replaying them, by webhook or reconciliation, grants nothing,
  restores nothing and raises one issue each, while new purchases grant as always.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoRepo.Clock
  alias StabileoRepo.Schemas.{AiCreditLot, AiModeReset, BillingIssue, BillingTransaction}

  @t0 ~U[2027-03-01 12:00:00Z]

  setup do
    use_provider("paddle")
    Clock.set(@t0)
    pack = price("credits_500") |> link_price("pri_pack")
    account = Factory.insert(:account)
    customer(account, "ctm_reset")
    {:ok, pack: pack, account: account}
  end

  defp pack_txn(order, id, billed, updated) do
    txn(
      id: id,
      customer: "ctm_reset",
      order: order,
      items: [item("pri_pack", Repo.preload(order, :price).price)],
      updated_at: updated
    )
    |> Map.put("billed_at", DateTime.to_iso8601(billed))
  end

  defp buy(account, pack, id, at) do
    order = order(account, pack, "credit_pack")
    {notify("transaction.completed", pack_txn(order, id, at, at)), order}
  end

  defp wipe(at) do
    Repo.delete_all(from(l in AiCreditLot, where: l.mode == "test"))
    Repo.delete_all(from(e in StabileoRepo.Schemas.AiLedgerEntry, where: e.mode == "test"))

    Repo.update_all(from(b in StabileoRepo.Schemas.AiBalance, where: b.mode == "test"),
      set: [balance_micros: 0]
    )

    Repo.insert!(%AiModeReset{
      mode: "test",
      reset_at: %{at | microsecond: {0, 6}},
      reason: "phase_b_rollback"
    })
  end

  test "a transaction from before the reset is replayed without credits; one after it grants", %{
    pack: pack,
    account: account
  } do
    {{:ok, :processed}, order} = buy(account, pack, "txn_before", DateTime.add(@t0, -3600))
    assert Ledger.balance(account.id, "test") == credits(500)

    wipe(@t0)
    assert DateTime.compare(Ledger.reset_at("test"), @t0) == :eq

    replay = pack_txn(order, "txn_before", DateTime.add(@t0, -3600), DateTime.add(@t0, 60))
    {:ok, :processed} = notify("transaction.updated", replay)

    {:ok, :processed} =
      notify("transaction.updated", %{
        replay
        | "updated_at" => DateTime.to_iso8601(DateTime.add(@t0, 90))
      })

    assert Ledger.balance(account.id, "test") == 0
    assert [issue] = Repo.all(from(i in BillingIssue, where: i.kind == "test_history_reset"))
    assert issue.external_id == "txn_before" and issue.status == "open"

    Clock.set(DateTime.add(@t0, 600))
    {{:ok, :processed}, _} = buy(account, pack, "txn_after", DateTime.add(@t0, 600))
    assert Ledger.balance(account.id, "test") == credits(500)

    assert Repo.aggregate(from(i in BillingIssue, where: i.kind == "test_history_reset"), :count) ==
             1

    assert Repo.get_by!(BillingTransaction, external_id: "txn_after").credits_granted_micros ==
             credits(500)
  end
end
