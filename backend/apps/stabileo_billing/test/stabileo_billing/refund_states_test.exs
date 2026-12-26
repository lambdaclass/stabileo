defmodule StabileoBilling.RefundStatesTest do
  @moduledoc """
  A refund through Paddle's states: pending approval takes nothing, approval takes once, a
  rejection takes nothing ever, a stale pending after the approval changes nothing, and refunds
  down to the last cent give back every credit with nothing left over and nothing taken twice.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoRepo.Schemas.{AiLedgerEntry, BillingAdjustment, BillingTransaction}

  setup do
    use_provider("paddle")
    account = Factory.insert(:account)
    pack = price("credits_500") |> link_price("pri_rs_500")
    customer(account, "ctm_rst")
    order = order(account, pack, "credit_pack")

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(id: "txn_rst", customer: "ctm_rst", order: order, items: [item("pri_rs_500", pack)])
      )

    {:ok, account: account}
  end

  defp adj(id, status, amount, at, type \\ "partial"),
    do:
      notify(
        "adjustment.updated",
        adjustment(id, "txn_rst",
          amount: amount,
          type: type,
          status: status,
          customer: "ctm_rst",
          at: at
        )
      )

  defp taken(a),
    do:
      Repo.one(
        from(e in AiLedgerEntry,
          where: e.account_id == ^a.id and e.kind == "refund",
          select: coalesce(sum(e.amount_micros), 0)
        )
      )
      |> then(&if(is_integer(&1), do: &1, else: Decimal.to_integer(&1)))

  test "pending approval takes nothing; approval takes once; a stale pending afterwards changes nothing",
       %{account: a} do
    {:ok, :processed} = adj("adj_p", "pending_approval", 400, ~U[2026-12-21 05:00:00Z])
    assert Ledger.balance(a.id, "test") == credits(500)
    {:ok, :processed} = adj("adj_p", "approved", 400, ~U[2026-12-21 05:10:00Z])
    assert Ledger.balance(a.id, "test") == credits(300)
    {:ok, _} = adj("adj_p", "pending_approval", 400, ~U[2026-12-21 05:05:00Z])
    {:ok, _} = adj("adj_p", "approved", 400, ~U[2026-12-21 05:20:00Z])
    assert Ledger.balance(a.id, "test") == credits(300)
    assert Repo.get_by!(BillingAdjustment, external_id: "adj_p").status == "approved"
    assert Repo.get_by!(BillingTransaction, external_id: "txn_rst").refunded_amount == 400
  end

  test "a rejected refund takes nothing ever, even delivered again, and leaves the payment refundable",
       %{account: a} do
    {:ok, :processed} = adj("adj_r", "pending_approval", 1_000, ~U[2026-12-21 05:00:00Z], "full")
    {:ok, :processed} = adj("adj_r", "rejected", 1_000, ~U[2026-12-21 05:10:00Z], "full")
    {:ok, _} = adj("adj_r", "rejected", 1_000, ~U[2026-12-21 05:10:00Z], "full")
    {:ok, _} = adj("adj_r", "approved", 1_000, ~U[2026-12-21 05:05:00Z], "full")
    assert Ledger.balance(a.id, "test") == credits(500)
    assert Repo.get_by!(BillingTransaction, external_id: "txn_rst").refunded_amount == 0

    {:ok, :processed} = adj("adj_r2", "approved", 1_000, ~U[2026-12-21 06:00:00Z], "full")
    assert Ledger.balance(a.id, "test") == 0
  end

  test "999 cents then the last cent: every credit back, nothing negative, nothing twice", %{
    account: a
  } do
    {:ok, :processed} = adj("adj_c1", "approved", 999, ~U[2026-12-21 05:00:00Z])
    first = -taken(a)

    assert first == div(5_000_000 * 999, 1_000)
    assert first == 4_995_000

    {:ok, :processed} = adj("adj_c2", "approved", 1, ~U[2026-12-21 05:01:00Z])
    assert -taken(a) == credits(500)
    assert Ledger.balance(a.id, "test") == 0
    {:ok, _} = adj("adj_c3", "approved", 1, ~U[2026-12-21 05:02:00Z])
    assert -taken(a) == credits(500)
    assert Ledger.balance(a.id, "test") == 0
    StabileoBilling.SpendHelpers.conserved!(a)
  end
end
