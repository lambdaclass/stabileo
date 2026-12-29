defmodule StabileoBilling.DecemberReplayTest do
  @moduledoc """
  The Paddle Sandbox run of 21 December 2026, replayed with synthetic ids and the amounts of the
  run: a 500-credit pack for USD 10 bought without Stabileo+, then Stabileo+ monthly for USD 20 with
  1,000 credits until 21 January 2027, whose transaction arrived as seven notifications, the first
  four without a subscription id. A separate synthetic live balance of 500 must never move.
  After each step the database, the API and the issues are asserted.
  """

  use StabileoBilling.ConnCase, async: false

  import Ecto.Query
  import StabileoBilling.PaddleBuilder
  import StabileoBilling.AdminConn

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
    test "Stabileo+: 2,000 minor units of USD, 10,000,000 micro-dollars, 1,000 credits; the pack: 1,000, 5,000,000 and 500" do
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

  describe "the 500-credit pack bought without Stabileo+ (historical permissive sandbox policy)" do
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

  describe "Stabileo+, seven notifications for one transaction" do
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

    test "with renewal off, the period ends: Stabileo+'s credits end, the pack stays; a later refund of Stabileo+ never touches the pack",
         %{account: a, pro: pro} do
      order = order(a, pro, "subscription")
      {:ok, _} = notify("subscription.created", sub_payload(), "evt_dec_sub_created")
      deliver_observed(order)

      ending = %{
        "action" => "cancel",
        "effective_at" => iso(elem(@period, 1)),
        "resume_at" => nil
      }

      {:ok, _} =
        at(
          ~U[2026-12-21 05:00:00Z],
          "subscription.updated",
          sub_payload(scheduled: ending, updated_at: ~U[2026-12-21 05:00:00Z]),
          "evt_dec_cancel"
        )

      end_at = elem(@period, 1)
      Clock.set(DateTime.add(end_at, -1))
      {:ok, _} = Ledger.expire_account(a.id, "test")
      assert balance(a) == credits(1_500)

      canceled =
        sub(@sub, @customer,
          price: "pri_dec_pro",
          status: "canceled",
          canceled_at: end_at,
          updated_at: DateTime.add(end_at, 1)
        )

      {:ok, _} =
        at(DateTime.add(end_at, 1), "subscription.canceled", canceled, "evt_dec_canceled")

      {:ok, _} = Ledger.expire_account(a.id, "test")
      assert balance(a) == credits(500)
      assert Repo.get_by!(BillingSubscription, external_id: @sub).status == "canceled"

      {:ok, _} =
        at(
          DateTime.add(end_at, 3_600),
          "adjustment.created",
          adjustment("adj_dec_pro_refund", @pro_txn,
            amount: 2_000,
            type: "full",
            customer: @customer,
            at: DateTime.add(end_at, 3_600)
          ),
          "evt_dec_pro_refund"
        )

      assert balance(a) == credits(500)
      assert balance(a, "live") == credits(500)
      assert Repo.get_by!(BillingTransaction, external_id: @pro_txn).refunded_amount == 2_000
      SpendHelpers.conserved!(a)
    end
  end

  describe "a simulator notification nothing local corresponds to" do
    setup do
      raw =
        txn(
          id: "txn_sim_orphan",
          customer: "ctm_unknown",
          items: [item("pri_dec_500", price("credits_500"))]
        )
        |> Map.put("status", "ready")
        |> Map.put("custom_data", nil)

      {:ok, :queued} = notify("transaction.updated", raw, "evt_sim_orphan")
      event = Repo.get_by!(BillingEvent, external_id: "evt_sim_orphan")
      for _ <- 2..Events.max_attempts(), do: Events.process(event.id)
      {:ok, event: Repo.reload!(event), raw: raw}
    end

    test "retries end, and the issue says it is unmatched, what was missing and how to recover, without credits",
         %{event: event} do
      assert event.status == "failed" and event.attempts == Events.max_attempts()
      [issue] = open_issues()
      assert issue.kind == "unmatched_event" and issue.external_id == "evt_sim_orphan"
      assert issue.details["transaction_id"] == "txn_sim_orphan"
      assert issue.details["status"] == "ready"
      assert issue.details["waiting_for"] == "owner"

      assert issue.details["known"] == %{
               "order" => false,
               "customer" => false,
               "subscription" => false
             }

      assert issue.details["recovery"] =~ "Nothing was credited"
      assert Repo.aggregate(from(l in AiCreditLot, where: l.mode == "test"), :count) == 0
      Oban.drain_queue(queue: :billing, with_scheduled: true)
      assert Repo.all(from(j in Oban.Job, where: j.state in ["available", "scheduled"])) == []
      assert length(open_issues()) == 1
    end

    test "the txn_ prefix alone authorizes nothing: no account, no order, no lot", %{event: event} do
      assert Repo.get_by(BillingTransaction, external_id: "txn_sim_orphan") == nil
      assert event.last_error =~ "not_ready"
    end

    test "staff retry is audit-logged first, needs the manager role, and changes nothing while still unmatched",
         %{event: event} do
      {_viewer, viewer} = admin_token("viewer")

      assert json_body(admin_request(:post, "/events/#{event.id}/retry", %{}, viewer), 403)[
               "error"
             ] ==
               "finance_forbidden"

      {admin, token} = admin_token("manager")
      body = json_body(admin_request(:post, "/events/#{event.id}/retry", %{}, token), 200)["data"]
      assert body["outcome"] == "failed" and body["status"] == "failed"
      assert body["attempts"] == Events.max_attempts() + 1
      audit = Repo.get_by!(StabileoRepo.Schemas.AdminAction, action: "billing.event_retry")
      assert audit.admin_id == admin.id and audit.target_id == event.id
      assert length(open_issues()) == 1
      assert Repo.aggregate(from(l in AiCreditLot, where: l.mode == "test"), :count) == 0

      assert json_body(
               admin_request(:post, "/events/#{Ecto.UUID.generate()}/retry", %{}, token),
               404
             )["error"] ==
               "not_found"
    end

    test "once the customer is linked to an account, a retry applies it, still without credits for a non-final status",
         %{event: event} do
      a = Factory.insert(:account)
      customer(a, "ctm_unknown")
      {admin, _token} = admin_token("manager")
      {:ok, %{event: after_retry, result: {:ok, :processed}}} = Events.retry(admin, event.id)
      assert after_retry.status == "processed"
      row = Repo.get_by!(BillingTransaction, external_id: "txn_sim_orphan")
      assert row.account_id == a.id and row.status == "ready"
      assert Ledger.balance(a.id, "test") == 0
    end
  end

  describe "the historical unexpected_transaction alert" do
    setup %{account: a, pro: pro} do
      order = order(a, pro, "subscription")
      {:ok, _} = notify("subscription.created", sub_payload(), "evt_dec_sub_created")
      deliver_observed(order)

      {:ok, issue} =
        StabileoBilling.Issues.open(
          "paddle",
          "test",
          "unexpected_transaction",
          "transaction",
          @pro_txn,
          a.id,
          %{
            price_id: "pri_dec_pro",
            product: "pro",
            kind: "credit_pack"
          }
        )

      {:ok, issue: issue, order: order}
    end

    test "the preview proves it superseded and changes nothing; a manager closes it once, audited",
         %{
           account: a,
           issue: issue
         } do
      {_v, viewer} = admin_token("viewer")

      preview =
        json_body(admin_request(:get, "/issues/#{issue.id}/evidence", %{}, viewer), 200)["data"]

      assert preview["closable"] == true
      assert Enum.all?(preview["checks"], & &1["ok"])

      assert Enum.map(preview["checks"], & &1["check"]) ==
               ~w(read_as_pack transaction_stored completed
               subscription_first plan_price product_matches_issue subscription_named subscription_order
               same_account granted_once_for_period no_other_open_issue)

      assert preview["transaction"]["credits_granted_micros"] == credits(1_000)
      assert Repo.reload!(issue).status == "open"

      assert json_body(
               admin_request(:post, "/issues/#{issue.id}/close-verified", %{}, viewer),
               403
             )["error"] ==
               "finance_forbidden"

      {admin, token} = admin_token("manager")

      closed =
        json_body(admin_request(:post, "/issues/#{issue.id}/close-verified", %{}, token), 200)[
          "data"
        ]

      assert closed["status"] == "resolved"

      assert closed["resolution_note"] =~
               "txn_dec_pro completed as subscription_first of sub_dec_replay, 1000 credits"

      saved = Repo.reload!(issue)
      assert saved.status == "resolved" and saved.resolved_by_id == admin.id

      audit =
        Repo.get_by!(StabileoRepo.Schemas.AdminAction, action: "billing.issue_close_verified")

      assert audit.target_id == issue.id and length(audit.details["checks"]) == 11
      assert balance(a) == credits(1_000)

      assert json_body(
               admin_request(:post, "/issues/#{issue.id}/close-verified", %{}, token),
               422
             )["details"] ==
               %{"status" => ["is already closed"]}
    end

    test "with another open issue on the same transaction it is not closable", %{
      account: a,
      issue: issue
    } do
      StabileoBilling.Issues.open(
        "paddle",
        "test",
        "amount_mismatch",
        "transaction",
        @pro_txn,
        a.id,
        %{}
      )

      {:ok, preview} = StabileoBilling.IssueEvidence.preview(issue.id)
      refute preview.closable

      assert %{ok: false, value: ["amount_mismatch"]} =
               Enum.find(preview.checks, &(&1.check == "no_other_open_issue"))

      {admin, _} = admin_token("manager")

      assert StabileoBilling.IssueEvidence.close(admin, issue.id) ==
               {:error, {:validation, %{"issue" => ["is not provably superseded"]}}}

      assert Repo.reload!(issue).status == "open"

      assert Repo.get_by(StabileoRepo.Schemas.AdminAction, action: "billing.issue_close_verified") ==
               nil
    end

    test "an issue of another kind, or a real pack mismatch, is never closable", %{account: a} do
      {:ok, other} =
        StabileoBilling.Issues.open("paddle", "test", "event_failed", "event", "evt_x", nil, %{})

      refute elem(StabileoBilling.IssueEvidence.preview(other.id), 1).closable

      order = order(a, price("credits_500"), "credit_pack")
      {:ok, _} = notify("transaction.completed", pack_payload(order))

      {:ok, pack_issue} =
        StabileoBilling.Issues.open(
          "paddle",
          "test",
          "unexpected_transaction",
          "transaction",
          @pack_txn,
          a.id,
          %{
            price_id: "pri_dec_500",
            product: "credits_500",
            kind: "credit_pack"
          }
        )

      {:ok, preview} = StabileoBilling.IssueEvidence.preview(pack_issue.id)
      refute preview.closable
      failed = for c <- preview.checks, not c.ok, do: c.check
      assert "subscription_first" in failed and "plan_price" in failed
    end

    test "a purchase still in progress is not closable" do
      {:ok, issue} =
        StabileoBilling.Issues.open(
          "paddle",
          "test",
          "unexpected_transaction",
          "transaction",
          "txn_dec_unknown",
          nil,
          %{
            price_id: "pri_dec_pro",
            product: "pro",
            kind: "credit_pack"
          }
        )

      {:ok, preview} = StabileoBilling.IssueEvidence.preview(issue.id)
      refute preview.closable
      assert %{ok: false} = Enum.find(preview.checks, &(&1.check == "transaction_stored"))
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
