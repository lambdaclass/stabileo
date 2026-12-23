defmodule StabileoBilling.AccountingEdgesTest do
  @moduledoc """
  Edges of the accounting the other suites do not reach: a transaction for zero, a discount, another
  currency, two notifications with the same `updated_at`, second against microsecond precision, a
  period across the new year, two plan changes in one period, and an adjustment that arrives
  before its transaction.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.Events
  alias StabileoRepo.Clock

  alias StabileoRepo.Schemas.{
    AiScheduledGrant,
    BillingEvent,
    BillingIssue,
    BillingSubscription,
    BillingTransaction
  }

  @t0 ~U[2027-12-20 12:00:00Z]
  @day 86_400

  setup do
    use_provider("paddle")
    Clock.set(@t0)
    pro = price("pro") |> link_price("pri_pro")
    pack = price("credits_500") |> link_price("pri_pack")
    account = Factory.insert(:account)
    customer(account, "ctm_edge")
    {:ok, pro: pro, pack: pack, account: account}
  end

  defp at(days, s \\ 0), do: DateTime.add(@t0, days * @day + s)

  defp spendable(account, now) do
    Clock.set(now)
    {:ok, _} = Ledger.expire_account(account.id, "test")
    Ledger.balance(account.id, "test")
  end

  defp pack_txn(account, pack, id, opts \\ []) do
    order = order(account, pack, "credit_pack")

    txn(
      Keyword.merge(
        [id: id, customer: "ctm_edge", order: order, items: [item("pri_pack", pack)]],
        opts
      )
    )
  end

  defp retry_pending do
    for _ <- 1..3 do
      Repo.all(from(e in BillingEvent, where: e.status in ["received", "failed"], select: e.id))
      |> Enum.each(&Events.process/1)
    end
  end

  defp subscribe(pro, period, updated_at) do
    {:ok, :processed} =
      notify(
        "subscription.created",
        sub("sub_edge", "ctm_edge", price: "pri_pro", period: period, updated_at: updated_at)
      )

    pro
  end

  test "a transaction for zero after a full discount grants the pack; a full refund takes it back whole",
       %{pack: pack, account: account} do
    {:ok, :processed} =
      notify("transaction.completed", pack_txn(account, pack, "txn_zero", total: 0))

    t = Repo.get_by!(BillingTransaction, external_id: "txn_zero")
    assert t.total == 0 and t.credits_granted_micros == credits(500)

    {:ok, :processed} =
      notify(
        "adjustment.created",
        adjustment("adj_zero", "txn_zero", amount: 0, type: "full", customer: "ctm_edge")
      )

    assert spendable(account, at(0, 60)) == 0

    assert Repo.get_by!(BillingTransaction, external_id: "txn_zero").credits_reversed_micros ==
             credits(500)
  end

  test "a discount lowers what was paid, not the credits; a partial refund is in proportion to what was paid",
       %{pack: pack, account: account} do
    {:ok, :processed} =
      notify("transaction.completed", pack_txn(account, pack, "txn_half", total: 500))

    assert spendable(account, at(0, 1)) == credits(500)

    {:ok, :processed} =
      notify(
        "adjustment.created",
        adjustment("adj_half", "txn_half", amount: 250, type: "partial", customer: "ctm_edge")
      )

    assert spendable(account, at(0, 60)) == credits(250)
  end

  test "another currency is raised and never credited", %{pack: pack, account: account} do
    eur = %{pack | currency: "EUR"}

    {:ok, _} =
      notify(
        "transaction.completed",
        pack_txn(account, pack, "txn_eur", items: [item("pri_pack", eur)])
      )

    assert Ledger.balance(account.id, "test") == 0
    assert Repo.get_by!(BillingIssue, kind: "currency_mismatch").external_id == "txn_eur"
  end

  test "two notifications with the same updated_at: both apply, the credits are granted once",
       %{pack: pack, account: account} do
    data = pack_txn(account, pack, "txn_same", updated_at: at(0))
    {:ok, :processed} = notify("transaction.completed", data, "evt_same_1")
    {:ok, :processed} = notify("transaction.updated", data, "evt_same_2")

    assert Repo.get_by!(BillingTransaction, external_id: "txn_same").credits_granted_micros ==
             credits(500)

    assert Ledger.balance(account.id, "test") == credits(500)
  end

  test "an update stamped to the second never overrides one stamped a fraction of that second later",
       %{pro: pro} do
    period = {at(0), at(30)}
    subscribe(pro, period, ~U[2027-12-20 12:00:00.500000Z])

    {:ok, _} =
      notify(
        "subscription.updated",
        sub("sub_edge", "ctm_edge",
          price: "pri_pro",
          period: period,
          status: "past_due",
          updated_at: ~U[2027-12-20 12:00:00Z]
        )
      )

    assert Repo.get_by!(BillingSubscription, external_id: "sub_edge").status == "active"
  end

  test "a period across the new year waits for its start and ends on its own day", %{
    pro: pro,
    account: account
  } do
    from = ~U[2027-12-31 00:00:00Z]
    to = ~U[2028-01-31 00:00:00Z]
    subscribe(pro, {at(-11), from}, at(-11))

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(
          id: "txn_newyear",
          customer: "ctm_edge",
          sub: "sub_edge",
          origin: "subscription_recurring",
          items: [item("pri_pro", pro)],
          period: {from, to}
        )
      )

    assert Repo.aggregate(from(g in AiScheduledGrant, where: g.status == "scheduled"), :count) ==
             1

    assert spendable(account, DateTime.add(from, -1)) == 0
    assert spendable(account, from) == credits(1_000)
    assert spendable(account, ~U[2028-01-01 00:00:00Z]) == credits(1_000)
    assert spendable(account, DateTime.add(to, -1)) == credits(1_000)
    assert spendable(account, to) == 0
  end

  test "two plan changes in one period: the upgrade grants the prorated difference, the downgrade neither grants nor takes back",
       %{
         pro: pro,
         account: account
       } do
    studio = studio_plan() |> link_price("pri_studio")
    period = {at(0), at(30)}
    subscribe(pro, period, at(0))

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(
          id: "txn_base",
          customer: "ctm_edge",
          sub: "sub_edge",
          origin: "subscription_recurring",
          items: [item("pri_pro", pro)],
          period: period
        )
      )

    change = fn id, price, plan, from ->
      txn(
        id: id,
        customer: "ctm_edge",
        sub: "sub_edge",
        origin: "subscription_update",
        items: [item(price, plan)],
        total: 100,
        period: {from, at(30)}
      )
    end

    Clock.set(at(10))

    {:ok, :processed} =
      notify("transaction.completed", change.("txn_up", "pri_studio", studio, at(10)))

    Clock.set(at(20))

    {:ok, :processed} =
      notify("transaction.completed", change.("txn_down", "pri_pro", pro, at(20)))

    granted = fn id ->
      Repo.get_by!(BillingTransaction, external_id: id).credits_granted_micros
    end

    assert granted.("txn_base") == credits(1_000)
    assert_in_delta granted.("txn_up"), div(credits(2_000) * 20, 30), credits(1)
    assert granted.("txn_down") == 0
    assert spendable(account, at(29)) == granted.("txn_base") + granted.("txn_up")
    assert spendable(account, at(30)) == 0
  end

  test "an adjustment that arrives before its transaction waits, then applies once the transaction is known",
       %{pack: pack, account: account} do
    {:ok, :queued} =
      notify(
        "adjustment.created",
        adjustment("adj_early", "txn_late", amount: 1_000, type: "full", customer: "ctm_edge")
      )

    assert Ledger.balance(account.id, "test") == 0
    {:ok, :processed} = notify("transaction.completed", pack_txn(account, pack, "txn_late"))
    retry_pending()

    assert spendable(account, at(0, 60)) == 0
    t = Repo.get_by!(BillingTransaction, external_id: "txn_late")
    assert t.credits_granted_micros == credits(500) and t.credits_reversed_micros == credits(500)
    refute Repo.exists?(from(e in BillingEvent, where: e.status != "processed"))
  end
end
