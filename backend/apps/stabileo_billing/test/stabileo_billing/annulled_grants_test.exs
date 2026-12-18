defmodule StabileoBilling.AnnulledGrantsTest do
  @moduledoc """
  A renewal paid before its period and annulled before it starts (refund or chargeback) stays
  annulled: no later update of the same transaction, resend, reconciliation or concurrent delivery
  brings its credits back, and nothing ignored by a conflict counts as granted.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.Events
  alias StabileoRepo.Clock
  alias StabileoRepo.Schemas.{AiLedgerEntry, AiScheduledGrant, BillingEvent, BillingTransaction}

  @t0 ~U[2027-05-01 12:00:00Z]
  @day 86_400

  setup do
    use_provider("paddle")
    Clock.set(@t0)
    pro = price("pro") |> link_price("pri_pro")
    account = Factory.insert(:account)
    customer(account, "ctm_an")

    {:ok, _} =
      notify(
        "subscription.created",
        sub("sub_an", "ctm_an", price: "pri_pro", period: {at(-10), at(20)}, updated_at: at(-10))
      )

    {:ok, pro: pro, account: account}
  end

  defp at(days, s \\ 0), do: DateTime.add(@t0, days * @day + s)

  defp renewal(pro, updated_at),
    do:
      txn(
        id: "txn_an_future",
        customer: "ctm_an",
        sub: "sub_an",
        origin: "subscription_recurring",
        items: [item("pri_pro", pro)],
        period: {at(20), at(50)},
        updated_at: updated_at
      )

  defp spendable(account, now) do
    Clock.set(now)
    {:ok, _} = Ledger.expire_account(account.id, "test")
    Ledger.balance(account.id, "test")
  end

  defp row, do: Repo.get_by!(BillingTransaction, external_id: "txn_an_future")

  defp refund(amount, id, type \\ "partial"),
    do:
      notify(
        "adjustment.created",
        adjustment(id, "txn_an_future",
          amount: amount,
          type: type,
          customer: "ctm_an",
          at: Clock.utc_now()
        )
      )

  test "refunded in full before its start, a later update of the transaction never brings it back",
       %{pro: pro, account: account} do
    {:ok, :processed} = notify("transaction.completed", renewal(pro, at(0)), "evt_an_1")
    {:ok, :processed} = refund(2_000, "adj_an_full", "full")
    assert Repo.get_by!(AiScheduledGrant, external_id: "txn_an_future").status == "closed"

    Clock.set(at(21))
    {:ok, :processed} = notify("transaction.completed", renewal(pro, at(21)), "evt_an_2")

    assert spendable(account, at(22)) == 0
    assert row().credits_granted_micros == credits(1_000)
    assert row().credits_reversed_micros == credits(1_000)
    refute Repo.exists?(from(e in AiLedgerEntry, where: e.external_id == "txn_an_future"))
  end

  test "resent before its start, with other event ids, it stays one grant and stays annulled", %{
    pro: pro,
    account: account
  } do
    {:ok, :processed} = notify("transaction.completed", renewal(pro, at(0)), "evt_an_a")
    {:ok, :processed} = refund(2_000, "adj_an_a", "full")

    for n <- 1..3,
        do: notify("transaction.completed", renewal(pro, at(0, n)), "evt_an_resend_#{n}")

    assert row().credits_granted_micros == credits(1_000)
    assert Repo.aggregate(AiScheduledGrant, :count) == 1
    assert spendable(account, at(25)) == 0
  end

  test "a partial refund before the start leaves only the rest, and a later update adds nothing",
       %{pro: pro, account: account} do
    {:ok, :processed} = notify("transaction.completed", renewal(pro, at(0)), "evt_an_p")
    {:ok, :processed} = refund(1_000, "adj_an_half")

    assert Repo.get_by!(AiScheduledGrant, external_id: "txn_an_future").amount_micros ==
             credits(500)

    {:ok, :processed} = notify("transaction.completed", renewal(pro, at(0, 30)), "evt_an_p2")
    assert spendable(account, at(20)) == credits(500)
    assert row().credits_granted_micros == credits(1_000)
    assert row().credits_reversed_micros == credits(500)
  end

  test "reconciliation replaying the transaction's events, again and again, adds nothing", %{
    pro: pro,
    account: account
  } do
    {:ok, :processed} = notify("transaction.completed", renewal(pro, at(0)), "evt_an_r")
    {:ok, :processed} = refund(2_000, "adj_an_r", "full")

    events =
      for {id, at} <- [{"evt_an_r", at(0)}, {"evt_an_r9", at(0, 99)}],
          do: %{
            "event_id" => id,
            "event_type" => "transaction.completed",
            "occurred_at" => iso(at),
            "data" => renewal(pro, at)
          }

    StabileoBilling.HttpStub.put(fn :get, path, _ ->
      if String.starts_with?(path, "/events"),
        do: {:ok, 200, %{"data" => events, "meta" => %{"pagination" => %{"has_more" => false}}}},
        else: {:ok, 200, %{"data" => [], "meta" => %{"pagination" => %{"has_more" => false}}}}
    end)

    for _ <- 1..3,
        do:
          {:ok, _} = StabileoBilling.Reconcile.run(StabileoBilling.Providers.Paddle, max_pages: 5)

    assert row().credits_granted_micros == credits(1_000)
    assert spendable(account, at(30)) == 0
  end

  test "concurrent deliveries of a renewal paid early make one waiting grant and count it once",
       %{pro: pro, account: account} do
    parent = self()
    data = renewal(pro, at(0))

    1..6
    |> Enum.map(fn n ->
      Task.async(fn ->
        Ecto.Adapters.SQL.Sandbox.allow(Repo, parent, self())
        Clock.set(@t0)
        notify("transaction.completed", data, "evt_an_c#{n}")
      end)
    end)
    |> Enum.each(&Task.await(&1, 15_000))

    for _ <- 1..3 do
      Repo.all(from(e in BillingEvent, where: e.status in ["received", "failed"], select: e.id))
      |> Enum.each(&Events.process/1)
    end

    assert Repo.aggregate(AiScheduledGrant, :count) == 1
    assert row().credits_granted_micros == credits(1_000)
    assert spendable(account, at(20)) == credits(1_000)
  end
end
