defmodule StabileoBilling.DecemberReplayTest do
  @moduledoc """
  The Paddle Sandbox run of 21 December 2026, replayed with synthetic ids and the amounts of the
  run: a 500-credit pack for USD 10 bought without Pro, then Stabileo Pro monthly for USD 20 with
  1,000 credits until 21 January 2027, whose transaction arrived as seven notifications, the first
  four without a subscription id. A separate synthetic live balance of 500 must never move.
  After each step the database, the API and the issues are asserted.
  """

  use StabileoBilling.ConnCase, async: false

  import Ecto.Query
  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.{Checkout, Events}
  alias StabileoBilling.SpendHelpers
  alias StabileoRepo.Clock

  alias StabileoRepo.Schemas.{
    AiCreditLot,
    AiLedgerEntry,
    BillingEvent,
    BillingIssue,
    BillingOrder,
    BillingSubscription,
    BillingTransaction
  }

  @customer "ctm_dec_replay"
  @sub "sub_dec_replay"
  @pack_txn "txn_dec_pack"
  @pro_txn "txn_dec_pro"
  @start ~U[2026-12-21 04:20:00Z]
  @period {~U[2026-12-21 04:30:51Z], ~U[2027-01-21 04:30:51Z]}

  setup do
    use_provider("paddle")
    Clock.set(@start)
    on_exit(fn -> Clock.reset() end)
    account = Factory.insert(:account)
    pro = price("pro") |> link_price("pri_dec_pro")
    pack = price("credits_500") |> link_price("pri_dec_500")
    customer(account, @customer)
    live_grant(account, 500)
    {:ok, account: account, pro: pro, pack: pack, token: log_in(account)}
  end

  defp live_grant(account, n) do
    {:ok, _} =
      Repo.transaction(fn ->
        {:ok, _, b} =
          Ledger.post(Ledger.lock(account.id, "live"), "admin_grant", credits(n), %{
            source: "replay-live",
            external_id: "replay-live-grant",
            lot: %{origin: "admin"}
          })

        b
      end)
  end

  defp balance(account, mode \\ "test"), do: Ledger.balance(account.id, mode)

  defp movements(account) do
    Repo.all(
      from(e in AiLedgerEntry,
        where: e.account_id == ^account.id and e.mode == "test",
        order_by: [asc: e.inserted_at, asc: e.id],
        select: {e.kind, e.amount_micros}
      )
    )
  end

  defp open_issues, do: Repo.all(from(i in BillingIssue, where: i.status == "open"))

  defp pack_payload(order, opts \\ []) do
    txn(
      [
        id: @pack_txn,
        customer: @customer,
        items: [item("pri_dec_500", price("credits_500"))],
        order: order,
        updated_at: Keyword.get(opts, :updated_at, ~U[2026-12-21 04:22:10Z]),
        billed_at: ~U[2026-12-21 04:22:09Z]
      ] ++ Keyword.take(opts, [:status])
    )
  end

  defp pro_snapshot(order, status, sub?, at, extra \\ []) do
    base =
      txn(
        id: @pro_txn,
        customer: @customer,
        sub: if(sub?, do: @sub),
        items: [item("pri_dec_pro", price("pro"))],
        period: if(status in ["paid", "completed"], do: @period),
        order: order,
        status: status,
        updated_at: at,
        billed_at: ~U[2026-12-21 04:30:51Z]
      )

    Enum.reduce(extra, base, fn {k, v}, acc -> Map.put(acc, k, v) end)
  end

  defp sub_payload(opts \\ []) do
    sub(@sub, @customer,
      price: "pri_dec_pro",
      period: @period,
      started_at: ~U[2026-12-21 04:30:51Z],
      updated_at: Keyword.get(opts, :updated_at, ~U[2026-12-21 04:30:52Z]),
      scheduled: Keyword.get(opts, :scheduled),
      status: Keyword.get(opts, :status, "active")
    )
  end

  @observed [
    {"transaction.updated", "draft", false, ~U[2026-12-21 04:29:02Z]},
    {"transaction.updated", "ready", false, ~U[2026-12-21 04:30:35Z]},
    {"transaction.paid", "paid", false, ~U[2026-12-21 04:30:51Z]},
    {"transaction.updated", "paid", false, ~U[2026-12-21 04:30:51Z]},
    {"transaction.updated", "paid", true, ~U[2026-12-21 04:30:52Z]},
    {"transaction.completed", "completed", true, ~U[2026-12-21 04:30:52Z]},
    {"transaction.updated", "completed", true, ~U[2026-12-21 04:30:52Z]}
  ]

  defp at(%DateTime{} = time, type, payload, id) do
    Clock.set(time)
    notify(type, payload, id)
  end

  defp deliver_observed(order, events \\ @observed) do
    for {{type, status, sub?, at}, n} <- Enum.with_index(events, 1) do
      {:ok, outcome} =
        at(at, type, pro_snapshot(order, status, sub?, at), "evt_dec_pro_#{n}_#{status}")

      outcome
    end
  end

  describe "units: money, micro-dollars and credits are three magnitudes" do
    test "Pro: 2,000 minor units of USD, 10,000,000 micro-dollars, 1,000 credits; the pack: 1,000, 5,000,000 and 500" do
      micros_per_credit = 10_000
      assert StabileoBilling.credit_micros() == micros_per_credit
      assert price("pro").unit_amount == 2_000 and price("pro").currency == "USD"
      assert price("pro").credits == 1_000
      assert credits(price("pro").credits) == 10_000_000
      assert price("credits_500").unit_amount == 1_000 and price("credits_500").credits == 500
      assert credits(price("credits_500").credits) == 5_000_000
      assert div(10_000_000, micros_per_credit) == 1_000
      refute div(10_000_000, 1_000_000) == 1_000
    end
  end

  describe "the 500-credit pack bought without Pro (historical permissive sandbox policy)" do
    test "by notification alone: one +500, the order completed, no issue", %{
      account: a,
      pack: pack
    } do
      order = order(a, pack, "credit_pack")
      assert {:ok, :processed} = notify("transaction.completed", pack_payload(order))
      assert balance(a) == credits(500) and balance(a, "live") == credits(500)
      assert movements(a) == [{"purchase", credits(500)}]
      assert Repo.get!(BillingOrder, order.id).status == "completed"
      assert open_issues() == []
    end

    test "by the browser's return alone, then the late notification: still one +500", %{
      account: a,
      pack: pack
    } do
      order = order(a, pack, "credit_pack")
      payload = pack_payload(order)

      StabileoBilling.HttpStub.put(fn :get, "/transactions/" <> _, _ ->
        {:ok, 200, %{"data" => payload}}
      end)

      {:ok, _} = Checkout.refresh(a, order.id)
      assert balance(a) == credits(500)
      assert {:ok, :processed} = notify("transaction.completed", payload)
      assert movements(a) == [{"purchase", credits(500)}]
      assert open_issues() == []
    end

    test "notification first, then the browser's return: still one +500", %{
      account: a,
      pack: pack
    } do
      order = order(a, pack, "credit_pack")
      payload = pack_payload(order)
      {:ok, :processed} = notify("transaction.completed", payload)

      StabileoBilling.HttpStub.put(fn :get, "/transactions/" <> _, _ ->
        {:ok, 200, %{"data" => payload}}
      end)

      {:ok, _} = Checkout.refresh(a, order.id)
      assert movements(a) == [{"purchase", credits(500)}]
    end
  end

  describe "Stabileo Pro, seven notifications for one transaction" do
    setup %{account: a, pack: pack} do
      order = order(a, pack, "credit_pack")
      {:ok, :processed} = notify("transaction.completed", pack_payload(order))
      :ok
    end

    test "in the observed order, subscription notifications before: no early issue, 1,000 once, one live subscription",
         %{account: a, pro: pro} do
      order = order(a, pro, "subscription")
      {:ok, _} = notify("subscription.created", sub_payload(), "evt_dec_sub_created")

      for {{type, status, sub?, at}, n} <- Enum.with_index(@observed, 1) do
        {:ok, _} = at(at, type, pro_snapshot(order, status, sub?, at), "evt_dec_pro_#{n}")
        assert open_issues() == [], "an issue opened after event #{n} (#{type}, #{status})"
      end

      assert_pro_settled(a)
    end

    test "in the observed order, subscription notifications after: same end state, no issue", %{
      account: a,
      pro: pro
    } do
      order = order(a, pro, "subscription")
      outcomes = deliver_observed(order)
      {:ok, _} = notify("subscription.created", sub_payload(), "evt_dec_sub_created")
      {:ok, _} = notify("subscription.activated", sub_payload(), "evt_dec_sub_activated")
      assert Enum.all?(outcomes, &(&1 in [:processed, :queued]))

      Enum.each(
        Repo.all(from(e in BillingEvent, where: e.status != "processed", select: e.id)),
        &Events.process/1
      )

      assert open_issues() == []
      assert_pro_settled(a)
    end

    test "a stored incomplete version with the same timestamp as the good one never undoes it", %{
      account: a,
      pro: pro
    } do
      order = order(a, pro, "subscription")
      at = ~U[2026-12-21 04:30:52Z]
      {:ok, _} = notify("subscription.created", sub_payload(), "evt_dec_sub_created")

      {:ok, :processed} =
        at(
          at,
          "transaction.completed",
          pro_snapshot(order, "completed", true, at),
          "evt_tie_good"
        )

      {:ok, _} =
        at(at, "transaction.updated", pro_snapshot(order, "paid", false, at), "evt_tie_stale")

      row = Repo.get_by!(BillingTransaction, external_id: @pro_txn)
      assert row.status == "completed" and row.kind == "subscription_first"
      assert open_issues() == []
      assert_pro_settled(a)
    end

    test "cancel at period end keeps 1,500 and the end date; keep my plan restores renewal, no purchase or movement",
         %{account: a, pro: pro, token: token} do
      order = order(a, pro, "subscription")
      {:ok, _} = notify("subscription.created", sub_payload(), "evt_dec_sub_created")
      deliver_observed(order)
      before = movements(a)

      ending = %{
        "action" => "cancel",
        "effective_at" => iso(elem(@period, 1)),
        "resume_at" => nil
      }

      {:ok, _} =
        notify(
          "subscription.updated",
          sub_payload(scheduled: ending, updated_at: ~U[2026-12-21 05:00:00Z]),
          "evt_dec_cancel"
        )

      view = json_body(request(:get, "/account", %{}, token), 200)["data"]
      assert view["subscription"]["cancel_at_period_end"] == true
      assert view["subscription"]["current_period_end"] == "2027-01-21T04:30:51Z"
      assert view["credits"]["balance_micros"] == credits(1_500)
      assert movements(a) == before

      {:ok, _} =
        notify(
          "subscription.updated",
          sub_payload(updated_at: ~U[2026-12-21 05:05:00Z]),
          "evt_dec_keep"
        )

      view = json_body(request(:get, "/account", %{}, token), 200)["data"]
      assert view["subscription"]["cancel_at_period_end"] == false
      assert view["subscription"]["current_period_end"] == "2027-01-21T04:30:51Z"
      assert movements(a) == before

      assert Repo.aggregate(from(t in BillingTransaction, where: t.account_id == ^a.id), :count) ==
               2

      assert balance(a, "live") == credits(500)
    end
  end

  defp assert_pro_settled(a) do
    row = Repo.get_by!(BillingTransaction, external_id: @pro_txn)
    assert row.status == "completed" and row.kind == "subscription_first"
    assert row.account_id == a.id and row.subscription_id
    assert balance(a) == credits(1_500)
    assert movements(a) == [{"purchase", credits(500)}, {"subscription_grant", credits(1_000)}]
    assert balance(a, "live") == credits(500)

    assert [%BillingSubscription{status: "active"}] =
             Repo.all(from(s in BillingSubscription, where: s.account_id == ^a.id))

    SpendHelpers.conserved!(a)
  end
end
