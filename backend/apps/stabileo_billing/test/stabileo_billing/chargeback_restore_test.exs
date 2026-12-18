defmodule StabileoBilling.ChargebackRestoreTest do
  @moduledoc """
  Restoring a reversed chargeback, as staff do after review: the credits come back with the window
  they were taken from, a reversal unlocks only the chargeback it reverses, and the transaction's
  money and credit figures stay coherent through later refunds.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.Fulfillment
  alias StabileoRepo.Clock

  alias StabileoRepo.Schemas.{
    AiCreditLot,
    AiLedgerEntry,
    AiScheduledGrant,
    BillingAdjustment,
    BillingIssue,
    BillingTransaction
  }

  @t0 ~U[2027-06-01 12:00:00Z]
  @day 86_400

  setup do
    use_provider("paddle")
    Clock.set(@t0)
    pro = price("pro") |> link_price("pri_pro")
    pack = price("credits_500") |> link_price("pri_pack")
    account = Factory.insert(:account)
    customer(account, "ctm_rs")
    admin = Factory.insert(:account)
    {:ok, pro: pro, pack: pack, account: account, admin: admin}
  end

  defp at(days, s \\ 0), do: DateTime.add(@t0, days * @day + s)

  defp spendable(account, now) do
    Clock.set(now)
    {:ok, _} = Ledger.expire_account(account.id, "test")
    Ledger.balance(account.id, "test")
  end

  defp adj(id, txn_id, opts),
    do:
      notify(
        "adjustment.created",
        adjustment(id, txn_id, Keyword.merge([customer: "ctm_rs", at: Clock.utc_now()], opts))
      )

  defp chargeback(id, txn_id, amount, type \\ "full"),
    do: adj(id, txn_id, action: "chargeback", amount: amount, type: type)

  defp reverse(id, txn_id, amount, type \\ "full"),
    do: adj(id, txn_id, action: "chargeback_reverse", amount: amount, type: type)

  defp restore(id, admin) do
    {:ok, result} =
      Repo.transaction(fn ->
        Fulfillment.restore_chargeback(Repo.get_by!(BillingAdjustment, external_id: id), admin.id)
      end)

    case result do
      {:ok, restored} -> restored
      error -> error
    end
  end

  defp txn_row(id), do: Repo.get_by!(BillingTransaction, external_id: id)

  defp subscribe(pro, period, txn_id) do
    {:ok, :processed} =
      notify(
        "subscription.created",
        sub("sub_rs", "ctm_rs", price: "pri_pro", period: {at(-10), at(20)}, updated_at: at(-10))
      )

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(
          id: txn_id,
          customer: "ctm_rs",
          sub: "sub_rs",
          origin: "subscription_recurring",
          items: [item("pri_pro", pro)],
          period: period,
          updated_at: Clock.utc_now()
        )
      )
  end

  defp buy_pack(account, pack, id) do
    order = order(account, pack, "credit_pack")

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(id: id, customer: "ctm_rs", order: order, items: [item("pri_pack", pack)])
      )
  end

  test "a chargeback on a period paid early, restored before it starts: the credits wait for the same start and end",
       %{pro: pro, account: account, admin: admin} do
    subscribe(pro, {at(20), at(50)}, "txn_rs_future")
    {:ok, :processed} = chargeback("adj_cb_f", "txn_rs_future", 2_000)
    cb = Repo.get_by!(BillingAdjustment, external_id: "adj_cb_f")
    assert cb.credits_reversed_micros == credits(1_000)

    assert DateTime.compare(cb.taken_starts_at, at(20)) == :eq and
             DateTime.compare(cb.taken_expires_at, at(50)) == :eq

    {:ok, :processed} = reverse("adj_rv_f", "txn_rs_future", 2_000)
    restored = restore("adj_cb_f", admin)
    assert restored.credits_restored_micros == credits(1_000)

    assert spendable(account, at(1)) == 0
    waiting = Repo.get_by!(AiScheduledGrant, lot_source_type: "billing_chargeback_restore")

    assert DateTime.compare(waiting.starts_at, at(20)) == :eq and
             DateTime.compare(waiting.lot_expires_at, at(50)) == :eq

    assert waiting.lot_origin == "subscription" and waiting.account_id == account.id and
             waiting.mode == "test"

    assert spendable(account, at(20)) == credits(1_000)
    assert spendable(account, at(50)) == 0
  end

  test "restored during its period, the credits end when the original lot ended", %{
    pro: pro,
    account: account,
    admin: admin
  } do
    subscribe(pro, {at(-10), at(20)}, "txn_rs_now")
    {:ok, :processed} = chargeback("adj_cb_n", "txn_rs_now", 2_000)
    assert spendable(account, at(1)) == 0
    {:ok, :processed} = reverse("adj_rv_n", "txn_rs_now", 2_000)
    _ = restore("adj_cb_n", admin)

    assert spendable(account, at(2)) == credits(1_000)
    lot = Repo.get_by!(AiCreditLot, source_type: "billing_chargeback_restore")
    assert DateTime.compare(lot.expires_at, at(20)) == :eq
    assert lot.origin == "subscription"
    entry = Repo.one!(from(e in AiLedgerEntry, where: e.kind == "chargeback_reversal"))
    assert entry.admin_id == admin.id and entry.external_id == "adj_cb_n"
    assert spendable(account, at(20)) == 0
  end

  test "after the original credits ended, nothing is restored", %{
    pro: pro,
    account: account,
    admin: admin
  } do
    subscribe(pro, {at(-10), at(20)}, "txn_rs_old")
    {:ok, :processed} = chargeback("adj_cb_o", "txn_rs_old", 2_000)
    Clock.set(at(25))
    {:ok, :processed} = reverse("adj_rv_o", "txn_rs_old", 2_000)

    assert {:error, {:validation, %{"adjustment" => ["its credits would already have ended"]}}} =
             restore("adj_cb_o", admin)

    refute Repo.exists?(from(e in AiLedgerEntry, where: e.kind == "chargeback_reversal"))
    assert spendable(account, at(26)) == 0
  end

  test "after a cancellation, a restore ends at the cancel instant, and one for a later period gives nothing",
       %{pro: pro, account: account, admin: admin} do
    subscribe(pro, {at(-10), at(20)}, "txn_rs_c1")
    {:ok, :processed} = chargeback("adj_cb_c1", "txn_rs_c1", 2_000)

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(
          id: "txn_rs_c2",
          customer: "ctm_rs",
          sub: "sub_rs",
          origin: "subscription_recurring",
          items: [item("pri_pro", pro)],
          period: {at(20), at(50)},
          updated_at: Clock.utc_now()
        )
      )

    {:ok, :processed} = chargeback("adj_cb_c2", "txn_rs_c2", 2_000)

    {:ok, :processed} =
      notify(
        "subscription.canceled",
        sub("sub_rs", "ctm_rs",
          price: "pri_pro",
          status: "canceled",
          canceled_at: at(5),
          updated_at: at(0, 30)
        )
      )

    {:ok, :processed} = reverse("adj_rv_c1", "txn_rs_c1", 2_000)
    {:ok, :processed} = reverse("adj_rv_c2", "txn_rs_c2", 2_000)

    _ = restore("adj_cb_c1", admin)
    lot = Repo.get_by!(AiCreditLot, source_type: "billing_chargeback_restore")
    assert DateTime.compare(lot.expires_at, at(5)) == :eq
    assert spendable(account, at(4)) == credits(1_000)
    assert spendable(account, at(5)) == 0

    assert {:error,
            {:validation,
             %{"adjustment" => ["its period starts after the subscription was canceled"]}}} =
             restore("adj_cb_c2", admin)
  end

  test "a reversal unlocks only the chargeback it reverses", %{
    pack: pack,
    account: account,
    admin: admin
  } do
    buy_pack(account, pack, "txn_rs_two")
    {:ok, :processed} = chargeback("adj_cb_a", "txn_rs_two", 400, "partial")
    {:ok, :processed} = chargeback("adj_cb_b", "txn_rs_two", 600, "partial")
    assert spendable(account, at(1)) == 0
    {:ok, :processed} = reverse("adj_rv_a", "txn_rs_two", 400, "partial")

    assert Repo.get_by!(BillingAdjustment, external_id: "adj_rv_a").reverses_adjustment_id ==
             Repo.get_by!(BillingAdjustment, external_id: "adj_cb_a").id

    assert {:error, {:validation, %{"adjustment" => ["has no reversal of it on record"]}}} =
             restore("adj_cb_b", admin)

    a = restore("adj_cb_a", admin)

    assert a.credits_restored_micros ==
             Repo.get_by!(BillingAdjustment, external_id: "adj_cb_a").credits_reversed_micros

    assert spendable(account, at(2)) == a.credits_restored_micros
  end

  test "refunds after a restore: money, credits taken, shortfall and restored credits stay coherent",
       %{pack: pack, account: account, admin: admin} do
    buy_pack(account, pack, "txn_rs_money")

    {:ok, _} =
      Repo.transaction(fn ->
        Ledger.post(Ledger.lock(account.id, "test"), "usage", -credits(100), %{source: "test"})
      end)

    {:ok, :processed} = chargeback("adj_cb_m", "txn_rs_money", 1_000)
    cb = Repo.get_by!(BillingAdjustment, external_id: "adj_cb_m")

    assert cb.credits_reversed_micros == credits(400) and
             cb.credits_unrecovered_micros == credits(100)

    assert txn_row("txn_rs_money").refunded_amount == 1_000

    {:ok, :processed} = reverse("adj_rv_m", "txn_rs_money", 1_000)
    assert txn_row("txn_rs_money").refunded_amount == 0

    assert Repo.get_by!(BillingAdjustment, external_id: "adj_cb_m").credits_unrecovered_micros ==
             0

    assert Repo.get_by!(BillingIssue, kind: "refund_unrecovered").status == "resolved"

    _ = restore("adj_cb_m", admin)
    t = txn_row("txn_rs_money")
    assert t.credits_reversed_micros == 0
    assert spendable(account, at(1)) == credits(400)

    {:ok, :processed} = adj("adj_rf_m", "txn_rs_money", amount: 500, type: "partial")
    t = txn_row("txn_rs_money")
    rf = Repo.get_by!(BillingAdjustment, external_id: "adj_rf_m")
    assert t.refunded_amount == 500
    assert t.credits_reversed_micros == rf.credits_reversed_micros
    assert rf.credits_reversed_micros + rf.credits_unrecovered_micros == credits(250)
    assert spendable(account, at(2)) == credits(400) - rf.credits_reversed_micros

    restored =
      Repo.all(
        from(a in BillingAdjustment,
          where: a.transaction_id == ^t.id,
          select: a.credits_restored_micros
        )
      )
      |> Enum.sum()

    taken =
      Repo.all(
        from(a in BillingAdjustment,
          where: a.transaction_id == ^t.id,
          select: a.credits_reversed_micros
        )
      )
      |> Enum.sum()

    assert t.credits_reversed_micros == taken - restored
  end
end
