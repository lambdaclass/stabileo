defmodule StabileoBilling.ReconcileScenariosTest do
  @moduledoc """
  Reconciliation over the situations the rest of billing tests on its own: a payment whose
  notifications never came, a renewal annulled before its start, and a cancellation. Running it
  again and again never changes a balance.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.{Checkout, Events, Reconcile, Simulator}
  alias StabileoBilling.Providers.Paddle
  alias StabileoRepo.Clock
  alias StabileoRepo.Schemas.{BillingEvent, BillingTransaction}

  @t0 ~U[2027-05-01 12:00:00Z]
  @day 86_400

  defp at(days, s \\ 0), do: DateTime.add(@t0, days * @day + s)

  defp spendable(account, now) do
    Clock.set(now)
    {:ok, _} = Ledger.expire_account(account.id, "test")
    Ledger.balance(account.id, "test")
  end

  defp retry_pending do
    for _ <- 1..3 do
      Repo.all(from(e in BillingEvent, where: e.status in ["received", "failed"], select: e.id))
      |> Enum.each(&Events.process/1)
    end
  end

  defp serve(events) do
    StabileoBilling.HttpStub.put(fn :get, path, _ ->
      if String.starts_with?(path, "/events"),
        do: {:ok, 200, %{"data" => events, "meta" => %{"pagination" => %{"has_more" => false}}}},
        else: {:ok, 200, %{"data" => [], "meta" => %{"pagination" => %{"has_more" => false}}}}
    end)
  end

  test "a payment whose notifications never arrive is found by reconciliation, once" do
    StabileoBilling.DataCase.lab_top_ups()
    account = Factory.insert(:account)
    {:ok, order, _} = Checkout.start(account, %{"price_id" => price("credits_500").id})

    {:ok, _} =
      Simulator.pay(account, order.id, %{"card" => "4242 4242 4242 4242", "delivery" => "dropped"})

    assert Ledger.balance(account.id, "test") == 0

    {:ok, report} = Reconcile.run()
    assert report.events.applied == 2 and report.events.complete
    assert Ledger.balance(account.id, "test") == credits(500)

    {:ok, report} = Reconcile.run()
    assert report.events.applied == 0 and report.transactions.recovered == 0
    assert Ledger.balance(account.id, "test") == credits(500)
  end

  describe "with Paddle" do
    setup do
      use_provider("paddle")
      Clock.set(@t0)
      pro = price("pro") |> link_price("pri_pro")
      account = Factory.insert(:account)
      customer(account, "ctm_rc")

      {:ok, :processed} =
        notify(
          "subscription.created",
          sub("sub_rc", "ctm_rc",
            price: "pri_pro",
            period: {at(-10), at(20)},
            updated_at: at(-10)
          )
        )

      {:ok, pro: pro, account: account}
    end

    defp renewal(pro, id, period, updated_at),
      do:
        txn(
          id: id,
          customer: "ctm_rc",
          sub: "sub_rc",
          origin: "subscription_recurring",
          items: [item("pri_pro", pro)],
          period: period,
          updated_at: updated_at
        )

    test "replaying a renewal annulled before its start, again and again, adds nothing", %{
      pro: pro,
      account: account
    } do
      {:ok, :processed} =
        notify(
          "transaction.completed",
          renewal(pro, "txn_rc_future", {at(20), at(50)}, at(0)),
          "evt_rc_1"
        )

      {:ok, :processed} =
        notify(
          "adjustment.created",
          adjustment("adj_rc", "txn_rc_future",
            amount: 2_000,
            type: "full",
            customer: "ctm_rc",
            at: at(0)
          )
        )

      serve(
        for {id, at} <- [{"evt_rc_1", at(0)}, {"evt_rc_9", at(0, 99)}],
            do: %{
              "event_id" => id,
              "event_type" => "transaction.completed",
              "occurred_at" => iso(at),
              "data" => renewal(pro, "txn_rc_future", {at(20), at(50)}, at)
            }
      )

      for _ <- 1..3, do: {:ok, _} = Reconcile.run(Paddle, max_pages: 5)

      assert Repo.get_by!(BillingTransaction, external_id: "txn_rc_future").credits_granted_micros ==
               credits(1_000)

      assert spendable(account, at(30)) == 0
    end

    test "after a cancellation, reconciling changes nothing", %{pro: pro, account: account} do
      {:ok, :processed} =
        notify("transaction.completed", renewal(pro, "txn_rc_now", {at(-10), at(20)}, at(-10)))

      {:ok, :processed} =
        notify(
          "subscription.canceled",
          sub("sub_rc", "ctm_rc",
            price: "pri_pro",
            status: "canceled",
            canceled_at: at(0),
            updated_at: at(0, 30)
          )
        )

      before = spendable(account, at(1))
      serve([])
      {:ok, _} = Reconcile.run(Paddle, max_pages: 1)
      retry_pending()
      assert spendable(account, at(1)) == before
      assert before == 0
    end
  end
end
