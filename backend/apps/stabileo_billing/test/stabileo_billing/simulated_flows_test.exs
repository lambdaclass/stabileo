defmodule StabileoBilling.SimulatedFlowsTest do
  @moduledoc """
  The commercial circuit end to end against the simulated provider, notification by notification,
  through the same webhook verification and fulfilment Paddle uses.
  """

  use StabileoBilling.DataCase, async: false

  import ExUnit.CaptureLog

  alias StabileoAi.Ledger
  alias StabileoBilling.{Account, Checkout, Events, Simulator}
  alias StabileoBilling.Providers.Simulated

  alias StabileoRepo.Schemas.{
    AiCreditLot,
    AiLedgerEntry,
    BillingEvent,
    BillingIssue,
    BillingOrder,
    BillingSubscription,
    BillingTransaction
  }

  @ok "4242 4242 4242 4242"
  @declined "4000 0000 0000 0002"
  @then_declines "4000 0027 6000 3184"

  setup do
    StabileoBilling.DataCase.lab_top_ups()
    {:ok, account: Factory.insert(:account)}
  end

  defp buy(account, key, card \\ @ok, opts \\ %{}) do
    {:ok, order, client} = Checkout.start(account, %{"price_id" => price(key).id})
    assert client.provider == "simulated"
    {:ok, order} = Simulator.pay(account, order.id, Map.merge(%{"card" => card}, opts))
    order
  end

  defp subscription(account), do: Repo.get_by!(BillingSubscription, account_id: account.id)

  defp lots(account, origin) do
    Repo.all(
      from(l in AiCreditLot,
        where: l.account_id == ^account.id and l.origin == ^origin,
        order_by: l.inserted_at
      )
    )
  end

  test "a new account is on the free plan with nothing to spend", %{account: account} do
    summary = Account.summary(account)
    assert summary.plan == "free"
    assert summary.sandbox
    assert summary.credits.balance_micros == 0
    assert summary.entitlements == %{"ai_service" => true}
  end

  test "buying Pro opens a subscription and grants the period's credits once, as test credits", %{
    account: account
  } do
    order = buy(account, "pro")

    assert order.status == "completed"
    sub = subscription(account)
    assert sub.status == "active"
    assert sub.mode == "test"
    assert sub.price_id == price("pro").id

    assert Ledger.balance(account.id, "test") == credits(1_000)
    assert Ledger.balance(account.id, "live") == 0

    [lot] = lots(account, "subscription")

    assert DateTime.compare(DateTime.truncate(lot.expires_at, :second), sub.current_period_end) ==
             :eq

    txn = Repo.get_by!(BillingTransaction, external_id: order.external_id)
    assert txn.kind == "subscription_first"
    assert txn.status == "completed"
    assert txn.total == 2_000
    assert txn.fee == 150
    assert txn.earnings == 1_850
    assert txn.credits_granted_micros == credits(1_000)
    assert Account.summary(account).plan == "pro"
  end

  test "tax and the currency paid never change the credits a product carries", %{account: account} do
    buy(account, "credits_500", @ok, %{"country" => "AR"})
    txn = Repo.one!(from(t in BillingTransaction, where: t.account_id == ^account.id))
    assert txn.tax == 210
    assert txn.total == 1_210
    assert txn.country == nil
    assert %{success: 1} = Oban.drain_queue(queue: :billing, with_scheduled: false)
    assert Repo.reload!(txn).country == "AR"
    assert Ledger.balance(account.id, "test") == credits(500)
  end

  test "spending takes the credits that expire first; packs survive the renewal, the month's do not",
       %{account: account} do
    buy(account, "pro")
    buy(account, "credits_500")
    assert Ledger.balance(account.id, "test") == credits(1_500)

    {:ok, _} = Simulator.consume(account, 300)
    [sub_lot] = lots(account, "subscription")
    [pack_lot] = lots(account, "purchase")
    assert sub_lot.remaining_micros == credits(700)
    assert pack_lot.remaining_micros == credits(500)

    {:ok, _} = Simulator.renew(subscription(account).id, %{})

    assert Repo.reload!(sub_lot).remaining_micros == 0

    assert [%AiLedgerEntry{amount_micros: amount}] =
             Repo.all(
               from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == "expiry")
             )

    assert amount == -credits(700)
    assert Repo.reload!(pack_lot).remaining_micros == credits(500)
    assert Ledger.balance(account.id, "test") == credits(1_500)

    {:ok, _} = Simulator.consume(account, 1_200)
    assert Repo.reload!(pack_lot).remaining_micros == credits(300)
  end

  test "running out of credits leaves the account usable and refuses only more spending", %{
    account: account
  } do
    buy(account, "credits_500")
    {:ok, 0} = Simulator.consume(account, 500)
    assert {:error, :ai_insufficient_balance} = Simulator.consume(account, 1)
    assert Account.summary(account).plan == "free"
  end

  test "a declined card grants nothing and leaves the order open to pay again", %{
    account: account
  } do
    order = buy(account, "pro", @declined)

    assert order.status == "open"
    assert Ledger.balance(account.id, "test") == 0
    assert Repo.all(BillingSubscription) == []
    failed_event = Repo.get_by!(BillingEvent, event_type: "transaction.payment_failed")
    assert failed_event.status == "processed"

    {:ok, order} = Simulator.pay(account, order.id, %{"card" => @ok})
    assert order.status == "completed"
    assert Ledger.balance(account.id, "test") == credits(1_000)
  end

  test "a renewal the card declines leaves the subscription past due until it is recovered", %{
    account: account
  } do
    buy(account, "pro", @then_declines)
    sub = subscription(account)

    {:ok, _} = Simulator.renew(sub.id, %{})
    assert Repo.reload!(sub).status == "past_due"
    assert Ledger.balance(account.id, "test") == 0

    {:ok, _} = Simulator.recover(sub.id, %{})
    assert Repo.reload!(sub).status == "active"
    assert Ledger.balance(account.id, "test") == credits(1_000)
  end

  test "a declined renewal is recovered from another request, whose clock never moved", %{
    account: account
  } do
    buy(account, "pro", @then_declines)
    sub = subscription(account)
    {:ok, _} = Simulator.renew(sub.id, %{})
    assert Repo.reload!(sub).status == "past_due"

    StabileoRepo.Clock.reset()
    {:ok, _} = Simulator.recover(sub.id, %{})
    assert Repo.reload!(sub).status == "active"
  end

  test "cancelling keeps the plan to the end of the period; reactivating takes it back", %{
    account: account
  } do
    buy(account, "pro")

    {:ok, sub} = Account.cancel(account)
    assert sub.cancel_at_period_end
    assert sub.status == "active"

    {:ok, sub} = Account.reactivate(account)
    refute sub.cancel_at_period_end

    {:ok, _} = Account.cancel(account)
    assert Ledger.balance(account.id, "test") == credits(1_000)
    period_end = Repo.reload!(sub).current_period_end

    {:ok, _} = Simulator.renew(sub.id, %{})
    assert Repo.reload!(sub).status == "canceled"
    assert Account.summary(account).plan == "free"
    assert [lot] = lots(account, "subscription")
    assert DateTime.compare(DateTime.truncate(lot.expires_at, :second), period_end) == :eq
    assert Ledger.balance(account.id, "test") == 0
  end

  test "sales stop by withdrawing the prices: subscribers still renew, cancel and get refunds", %{
    account: account
  } do
    buy(account, "pro")
    sub = subscription(account)
    admin = Factory.insert(:account)

    prices = Enum.map(["pro", "credits_500", "credits_1500"], &price/1)

    for price <- prices do
      {:ok, _} =
        StabileoBilling.Catalog.set_price_active(admin, price.id, false, %{
          "reason" => "sales stopped"
        })
    end

    newcomer = Factory.insert(:account)

    for price <- prices do
      assert {:error, {:validation, %{"price_id" => ["is not on sale"]}}} =
               Checkout.start(newcomer, %{"price_id" => price.id})
    end

    {:ok, _} = Simulator.renew(sub.id, %{})
    assert Repo.reload!(sub).status == "active"
    assert length(lots(account, "subscription")) == 2
    assert Ledger.balance(account.id, "test") == credits(1_000)

    {:ok, cancelled} = Account.cancel(account)
    assert cancelled.cancel_at_period_end

    renewal =
      Repo.one!(
        from(t in BillingTransaction,
          where: t.account_id == ^account.id,
          order_by: [desc: t.billed_at],
          limit: 1
        )
      )

    {:ok, _} = Simulator.refund(renewal.id, %{"type" => "full"})
    assert Repo.reload!(renewal).refunded_amount == renewal.total
    assert Ledger.balance(account.id, "test") == 0
  end

  test "a partial refund takes back credits in proportion; a full one the rest", %{
    account: account
  } do
    buy(account, "credits_1500")
    txn = Repo.one!(from(t in BillingTransaction, where: t.account_id == ^account.id))

    {:ok, _} = Simulator.refund(txn.id, %{"type" => "partial", "amount" => 1_000})
    assert Ledger.balance(account.id, "test") == credits(900)
    assert Repo.reload!(txn).refunded_amount == 1_000

    {:ok, _} = Simulator.refund(txn.id, %{"type" => "full"})
    assert Ledger.balance(account.id, "test") == 0
    assert Repo.reload!(txn).credits_reversed_micros == credits(1_500)
  end

  test "a refund after the credits were spent takes what is left and raises the rest for review; a new pack is untouched",
       %{account: account} do
    buy(account, "credits_500")
    {:ok, _} = Simulator.consume(account, 400)
    txn = Repo.one!(from(t in BillingTransaction, where: t.account_id == ^account.id))

    {:ok, _} = Simulator.refund(txn.id, %{"type" => "full"})
    assert Ledger.balance(account.id, "test") == 0
    assert Repo.reload!(txn).credits_reversed_micros == credits(100)

    assert [%BillingIssue{kind: "refund_unrecovered", details: details}] = Repo.all(BillingIssue)
    assert details["credits_unrecovered_micros"] == credits(400)

    buy(account, "credits_500")
    assert Ledger.balance(account.id, "test") == credits(500)
  end

  test "a chargeback on a pack half spent takes what is left, raises the chargeback and the rest; its reversal waits for staff",
       %{account: account} do
    buy(account, "credits_500")
    {:ok, _} = Simulator.consume(account, 250)
    txn = Repo.one!(from(t in BillingTransaction, where: t.account_id == ^account.id))

    {:ok, _} = Simulator.chargeback(txn.id, %{})
    assert Ledger.balance(account.id, "test") == 0
    kinds = Repo.all(from(i in BillingIssue, select: i.kind)) |> Enum.sort()
    assert kinds == ["chargeback", "refund_unrecovered"]

    {:ok, _} = Simulator.chargeback(txn.id, %{"reverse" => true})
    assert Ledger.balance(account.id, "test") == 0
    assert Repo.exists?(from(i in BillingIssue, where: i.kind == "chargeback_reversed"))
  end

  test "a notification delivered twice, or in reverse order, grants once", %{account: account} do
    buy(account, "pro", @ok, %{"delivery" => "duplicate"})
    assert Ledger.balance(account.id, "test") == credits(1_000)
    assert Repo.aggregate(from(e in BillingEvent, where: e.deliveries == 2), :count) == 4

    other = Factory.insert(:account)
    buy(other, "pro", @ok, %{"delivery" => "reversed"})
    assert Ledger.balance(other.id, "test") == credits(1_000)
    assert subscription(other).status == "active"
  end

  test "a notification held back is covered by the browser's return; arriving later it adds nothing",
       %{account: account} do
    order = buy(account, "credits_500", @ok, %{"delivery" => "delayed"})
    assert order.status == "open"
    assert Ledger.balance(account.id, "test") == 0

    {:ok, order} = Checkout.refresh(account, order.id)
    assert order.status == "completed"
    assert Ledger.balance(account.id, "test") == credits(500)

    {:ok, 2} = Simulated.flush_delayed()
    assert Ledger.balance(account.id, "test") == credits(500)
  end

  test "a crash between the payment and the credit loses nothing: the stored event is applied on retry",
       %{account: account} do
    Application.put_env(:stabileo_billing, :faults, %{after_transaction_row: :raise})
    on_exit(fn -> Application.delete_env(:stabileo_billing, :faults) end)

    capture_log(fn -> buy(account, "credits_500") end)
    Application.delete_env(:stabileo_billing, :faults)

    assert Ledger.balance(account.id, "test") == 0
    failed = Repo.all(from(e in BillingEvent, where: e.status == "failed"))
    assert failed != []
    assert Repo.all(BillingTransaction) == []
    assert_enqueued(worker: StabileoBilling.Workers.ProcessEvent)

    Enum.each(failed, &Events.process(&1.id))
    assert Ledger.balance(account.id, "test") == credits(500)
    Enum.each(failed, &Events.process(&1.id))
    assert Ledger.balance(account.id, "test") == credits(500)
  end

  test "the same event applied by several processes at once grants once", %{account: account} do
    order = buy(account, "credits_500", @ok, %{"delivery" => "delayed"})
    {:ok, 2} = Simulated.flush_delayed()
    _ = order
    event = Repo.get_by!(BillingEvent, event_type: "transaction.completed")
    Repo.update_all(from(e in BillingEvent), set: [status: "received"])
    Repo.update_all(from(t in BillingTransaction), set: [credits_granted_micros: 0, lot_id: nil])
    Repo.delete_all(StabileoRepo.Schemas.AiCreditAllocation)
    Repo.delete_all(AiCreditLot)
    Repo.delete_all(AiLedgerEntry)
    Repo.update_all(StabileoRepo.Schemas.AiBalance, set: [balance_micros: 0])

    1..6
    |> Enum.map(fn _ -> Task.async(fn -> Events.process(event.id) end) end)
    |> Enum.each(&Task.await(&1, 10_000))

    assert Ledger.balance(account.id, "test") == credits(500)
    assert Repo.aggregate(from(e in AiLedgerEntry, where: e.kind == "purchase"), :count) == 1
  end

  test "two checkouts for the same price at once open one order", %{account: account} do
    price_id = price("pro").id

    results =
      1..4
      |> Enum.map(fn _ ->
        Task.async(fn -> Checkout.start(account, %{"price_id" => price_id}) end)
      end)
      |> Enum.map(&Task.await(&1, 10_000))

    ids = for {:ok, order, _} <- results, uniq: true, do: order.id
    assert length(ids) == 1
    assert Repo.aggregate(BillingOrder, :count) == 1
  end

  test "a subscribed account cannot open a second subscription checkout", %{account: account} do
    buy(account, "pro")

    assert {:error, :billing_already_subscribed} =
             Checkout.start(account, %{"price_id" => price("pro").id})
  end

  test "changing to a richer plan mid-period grants the prorated difference once", %{
    account: account
  } do
    buy(account, "pro")
    admin = Factory.insert(:admin)
    pro = price("pro")

    {:ok, v2} =
      StabileoBilling.Catalog.create_price(admin, pro.product_id, %{
        "currency" => "USD",
        "unit_amount" => 4_000,
        "interval" => "month",
        "credits" => 2_000,
        "credit_expiry" => "period_end",
        "reason" => "test of a plan change"
      })

    {:ok, sub} = Account.change_plan(account, %{"price_id" => v2.id})
    assert sub.price_id == v2.id
    assert_in_delta Ledger.balance(account.id, "test"), credits(2_000), credits(2)

    assert Repo.aggregate(from(e in AiLedgerEntry, where: e.kind == "subscription_grant"), :count) ==
             2
  end

  test "sandbox payments never become credits the real AI provider can spend", %{account: account} do
    buy(account, "pro")
    buy(account, "credits_1500")
    assert Ledger.balance(account.id, "test") == credits(2_500)
    assert Ledger.balance(account.id, "live") == 0

    assert Repo.all(
             from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.mode == "live")
           ) == []

    {:ok, _} = StabileoRepo.Features.set_ai_service_enabled(true)

    assert {:error, :ai_insufficient_balance} =
             StabileoAi.Requests.start(account, %{
               "model" => "anthropic/claude-opus-5.5",
               "max_completion_tokens" => 100,
               "messages" => [%{"role" => "user", "content" => "hi"}]
             })
  end

  test "a notification signed with another secret, or too old, is rejected and stores nothing" do
    raw =
      ~s({"event_id":"evt_x","event_type":"transaction.completed","occurred_at":"2026-12-17T00:00:00Z","data":{"id":"txn_x"}})

    ts = System.system_time(:second)
    bad = StabileoBilling.Paddle.Signature.header("another", ts, raw)
    old = StabileoBilling.Paddle.Signature.header("sim_test_secret", ts - 60, raw)

    assert {:error, :invalid_signature} =
             Events.receive_notification("simulated", raw, [{"paddle-signature", bad}])

    assert {:error, :invalid_signature} =
             Events.receive_notification("simulated", raw, [{"paddle-signature", old}])

    assert {:error, :invalid_signature} =
             Events.receive_notification("simulated", raw <> " ", [
               {"paddle-signature",
                StabileoBilling.Paddle.Signature.header("sim_test_secret", ts, raw)}
             ])

    assert Repo.all(BillingEvent) == []
  end

  test "pausing drops the period as Paddle does; resuming bills a new one and the paused period's credits end",
       %{account: account} do
    buy(account, "pro")
    sub = subscription(account)

    {:ok, _} = Simulator.pause(sub.id, %{})
    paused = subscription(account)
    assert paused.status == "paused"
    assert paused.current_period_start == nil and paused.current_period_end == nil
    assert Ledger.balance(account.id, "test") == credits(1_000)

    later = DateTime.utc_now() |> DateTime.add(60) |> DateTime.to_iso8601()
    {:ok, _} = Simulator.resume(sub.id, %{"starts_at" => later})
    resumed = subscription(account)
    assert resumed.status == "active"
    assert resumed.current_period_end
    assert Ledger.balance(account.id, "test") == credits(1_000)
    assert [%{remaining_micros: 0}, %{remaining_micros: left}] = lots(account, "subscription")
    assert left == credits(1_000)
  end

  test "paused and not resumed, the period's credits last until the period's original end, not a moment more",
       %{account: account} do
    buy(account, "pro")
    sub = subscription(account)
    ends = sub.current_period_end
    {:ok, _} = Simulator.pause(sub.id, %{})

    StabileoRepo.Clock.set(DateTime.add(ends, -1))
    {:ok, _} = Ledger.expire_account(account.id, "test")
    assert Ledger.balance(account.id, "test") == credits(1_000)

    StabileoRepo.Clock.set(ends)
    {:ok, _} = Ledger.expire_account(account.id, "test")
    assert Ledger.balance(account.id, "test") == 0
  end
end
