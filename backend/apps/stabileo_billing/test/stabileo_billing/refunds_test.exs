defmodule StabileoBilling.RefundsTest do
  @moduledoc """
  Refunds, chargebacks and their reversals against expired, spent and partly refunded credits.
  Where the commercial policy is still open (`refund_reach`), both options are pinned down so the
  choice is made knowing what each does.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.{CreditPolicy, Ledger}
  alias StabileoRepo.Features
  alias StabileoBilling.HttpStub
  alias StabileoBilling.Workers.CancelRefunded
  alias StabileoRepo.Schemas.{AiCreditLot, BillingIssue, BillingSubscription, BillingTransaction}

  setup do
    use_provider("paddle")
    pack = price("credits_500") |> link_price("pri_pack")
    pro = price("pro") |> link_price("pri_pro")
    account = Factory.insert(:account)
    customer(account, "ctm_f")
    {:ok, pack: pack, pro: pro, account: account}
  end

  defp buy_pack(account, pack, id) do
    order = order(account, pack, "credit_pack")

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(id: id, customer: "ctm_f", order: order, items: [item("pri_pack", pack)])
      )

    Repo.get_by!(BillingTransaction, external_id: id)
  end

  defp refund(txn_id, id, opts),
    do:
      notify(
        "adjustment.created",
        adjustment(id, txn_id, Keyword.put_new(opts, :customer, "ctm_f"))
      )

  defp spend(account, micros) do
    balance = Ledger.lock(account.id, "test")
    {:ok, _entry, _balance} = Ledger.post(balance, "usage", -micros, %{source: "test"})
  end

  defp policy(key, value), do: {:ok, _} = Features.set_ai_credit_policy(%{key => value}, "test")

  defp balance(account), do: Ledger.balance(account.id, "test")

  test "three partial refunds that add up to the price take back every credit, with no residue from rounding",
       %{account: account, pack: pack} do
    buy_pack(account, pack, "txn_thirds")
    {:ok, _} = refund("txn_thirds", "adj_1", amount: 333)
    {:ok, _} = refund("txn_thirds", "adj_2", amount: 333)
    assert balance(account) == credits(500) - 2 * div(credits(500) * 333, 1_000)
    {:ok, _} = refund("txn_thirds", "adj_3", amount: 334)

    assert balance(account) == 0

    assert Repo.get_by!(BillingTransaction, external_id: "txn_thirds").credits_reversed_micros ==
             credits(500)
  end

  describe "a plan whose payment is refunded" do
    setup %{account: account, pro: pro} do
      period = {days(-2), days(28)}
      subscribe("sub_r", period)
      pay(account, pro, "txn_r", "sub_r", period)
      {:ok, period: period, sub: Repo.get_by!(BillingSubscription, external_id: "sub_r")}
    end

    defp subscribe(id, period, opts \\ []) do
      {:ok, :processed} =
        notify(
          Keyword.get(opts, :event, "subscription.created"),
          sub(
            id,
            "ctm_f",
            Keyword.merge([price: "pri_pro", period: period], Keyword.delete(opts, :event))
          )
        )
    end

    defp pay(account, pro, id, sub_id, period, opts \\ []) do
      {:ok, :processed} =
        notify(
          "transaction.completed",
          txn(
            Keyword.merge(
              [
                id: id,
                customer: "ctm_f",
                sub: sub_id,
                order: order(account, pro),
                items: [item("pri_pro", pro)],
                period: period
              ],
              opts
            )
          )
        )
    end

    defp total(id), do: Repo.get_by!(BillingTransaction, external_id: id).total

    test "ends at the provider at once, and keeps the credits of a pack",
         %{account: account, pack: pack, sub: sub} do
      buy_pack(account, pack, "txn_kept_pack")
      {:ok, _} = refund("txn_r", "adj_r", amount: total("txn_r"), type: "full")
      assert_enqueued(worker: CancelRefunded, args: %{subscription_id: sub.id})

      HttpStub.put(fn :post, "/subscriptions/sub_r/cancel", _ ->
        now = DateTime.utc_now()

        {:ok, 200,
         %{
           "data" =>
             sub("sub_r", "ctm_f",
               price: "pri_pro",
               status: "canceled",
               canceled_at: now,
               updated_at: now
             )
         }}
      end)

      assert :ok = perform_job(CancelRefunded, %{subscription_id: sub.id})

      assert_received {:paddle_request, :post, "/subscriptions/sub_r/cancel",
                       %{effective_from: "immediately"}, _}

      assert Repo.reload!(sub).status == "canceled"
      assert balance(account) == credits(500)

      assert :ok = perform_job(CancelRefunded, %{subscription_id: sub.id})
      refute_received {:paddle_request, :post, _, _, _}
    end

    test "goes on after a partial refund, and ends when the parts add up to the price",
         %{sub: sub} do
      half = div(total("txn_r"), 2)
      {:ok, _} = refund("txn_r", "adj_h1", amount: half)
      refute_enqueued(worker: CancelRefunded)
      assert :ok = perform_job(CancelRefunded, %{subscription_id: sub.id})
      refute_received {:paddle_request, :post, _, _, _}

      {:ok, _} = refund("txn_r", "adj_h2", amount: total("txn_r") - half)
      assert_enqueued(worker: CancelRefunded, args: %{subscription_id: sub.id})
    end

    test "goes on while the refund is not approved, and after a chargeback" do
      {:ok, _} =
        refund("txn_r", "adj_p", amount: total("txn_r"), type: "full", status: "pending_approval")

      refute_enqueued(worker: CancelRefunded)

      {:ok, _} =
        refund("txn_r", "adj_cb", amount: total("txn_r"), type: "full", action: "chargeback")

      refute_enqueued(worker: CancelRefunded)
    end

    test "goes on when what is refunded is an earlier period", %{sub: sub} do
      subscribe("sub_r", {days(28), days(58)},
        event: "subscription.updated",
        updated_at: days(28)
      )

      {:ok, _} = refund("txn_r", "adj_past", amount: total("txn_r"), type: "full")
      refute_enqueued(worker: CancelRefunded)
      assert :ok = perform_job(CancelRefunded, %{subscription_id: sub.id})
      refute_received {:paddle_request, :post, _, _, _}
    end

    for {order, steps} <- [
          {"with the subscription's notification", [:subscription, :payment]},
          {"before the subscription's notification", [:payment]}
        ] do
      test "refunding the previous period after the renewal was paid, #{order}, leaves the new one whole",
           %{account: account, pack: pack, pro: pro, sub: sub} do
        buy_pack(account, pack, "txn_kept")
        next = {days(28), days(58)}

        for step <- unquote(steps) do
          case step do
            :subscription ->
              subscribe("sub_r", next, event: "subscription.updated", updated_at: days(1))

            :payment ->
              pay(account, pro, "txn_n2", "sub_r", next,
                order: nil,
                origin: "subscription_recurring"
              )
          end
        end

        renewal = Repo.get_by!(BillingTransaction, external_id: "txn_n2")
        assert renewal.credits_granted_micros == credits(1_000)

        {:ok, _} = refund("txn_r", "adj_n1", amount: total("txn_r"), type: "full")

        refute_enqueued(worker: CancelRefunded)
        assert :ok = perform_job(CancelRefunded, %{subscription_id: sub.id})
        refute_received {:paddle_request, :post, _, _, _}
        assert Repo.reload!(sub).status == "active"
        after_refund = Repo.reload!(renewal)
        assert {after_refund.refunded_amount, after_refund.credits_reversed_micros} == {0, 0}
        assert balance(account) == credits(500)

        {:ok, _} = refund("txn_n2", "adj_n2", amount: total("txn_n2"), type: "full")
        assert_enqueued(worker: CancelRefunded, args: %{subscription_id: sub.id})
      end
    end

    test "is tried again when the provider refuses the cancel", %{sub: sub} do
      {:ok, _} = refund("txn_r", "adj_e", amount: total("txn_r"), type: "full")
      HttpStub.put(fn _, _, _ -> {:ok, 500, %{}} end)
      assert {:error, _} = perform_job(CancelRefunded, %{subscription_id: sub.id})
      assert Repo.reload!(sub).status == "active"
    end
  end

  for point <- [:after_adjustment_row, :after_credits_taken] do
    test "a crash at #{point} leaves nothing half applied, and the retry takes the credits once",
         %{account: account, pack: pack} do
      buy_pack(account, pack, "txn_crash")
      Application.put_env(:stabileo_billing, :faults, %{unquote(point) => :raise})
      on_exit(fn -> Application.delete_env(:stabileo_billing, :faults) end)

      try do
        refund("txn_crash", "adj_crash", amount: 500)
      rescue
        RuntimeError -> :crashed
      end

      txn = fn -> Repo.get_by!(BillingTransaction, external_id: "txn_crash") end
      assert balance(account) == credits(500)
      assert {txn.().refunded_amount, txn.().credits_reversed_micros} == {0, 0}
      refute Repo.get_by(StabileoRepo.Schemas.BillingAdjustment, external_id: "adj_crash")

      Application.delete_env(:stabileo_billing, :faults)
      for _ <- 1..2, do: refund("txn_crash", "adj_crash", amount: 500)
      assert balance(account) == credits(250)
      assert {txn.().refunded_amount, txn.().credits_reversed_micros} == {500, credits(250)}
    end
  end

  test "refunds that add up to more than the price never take back more than was granted",
       %{account: account, pack: pack} do
    buy_pack(account, pack, "txn_over")
    for n <- 1..5, do: refund("txn_over", "adj_o#{n}", amount: 400)
    assert balance(account) == 0

    assert Repo.get_by!(BillingTransaction, external_id: "txn_over").credits_reversed_micros ==
             credits(500)
  end

  test "the same refund delivered three times takes back once", %{account: account, pack: pack} do
    buy_pack(account, pack, "txn_once")
    for _ <- 1..3, do: refund("txn_once", "adj_once", amount: 500)
    assert balance(account) == credits(250)
  end

  test "a refund that arrives before its payment waits, and is applied after it", %{
    account: account,
    pack: pack
  } do
    assert {:ok, :queued} = refund("txn_late", "adj_early", amount: 1_000, type: "full")
    buy_pack(account, pack, "txn_late")
    assert balance(account) == credits(500)

    StabileoBilling.Events.stuck(10)
    |> Enum.concat(
      Repo.all(
        from(e in StabileoRepo.Schemas.BillingEvent, where: e.status == "failed", select: e.id)
      )
    )
    |> Enum.uniq()
    |> Enum.each(&StabileoBilling.Events.process/1)

    assert balance(account) == 0
  end

  describe "credits already gone" do
    test "sandbox default: spent credits refunded in full are not taken from elsewhere; the shortfall is raised once for review",
         %{account: account, pack: pack} do
      buy_pack(account, pack, "txn_free")
      buy_pack(account, pack, "txn_spent0")
      spend(account, credits(500))

      lot =
        StabileoBilling.Fulfillment.granted_lot(
          "paddle",
          Repo.get_by!(BillingTransaction, external_id: "txn_free")
        )

      assert lot.remaining_micros == 0

      for _ <- 1..2, do: {:ok, _} = refund("txn_free", "adj_free", amount: 1_000, type: "full")

      assert balance(account) == credits(500)
      [issue] = Repo.all(from(i in BillingIssue, where: i.kind == "refund_unrecovered"))
      assert issue.details["credits_unrecovered_micros"] == credits(500)
      adj = Repo.get_by!(StabileoRepo.Schemas.BillingAdjustment, external_id: "adj_free")
      assert adj.credits_unrecovered_micros == credits(500) and adj.credits_reversed_micros == 0

      {:ok, _} = refund("txn_free", "adj_free_2", amount: 1_000, type: "full")

      assert Repo.aggregate(
               from(i in BillingIssue, where: i.kind == "refund_unrecovered"),
               :count
             ) == 1

      assert balance(account) == credits(500)
    end

    test "spent credits refunded in full leave the balance negative (lot_then_balance)",
         %{account: account, pack: pack} do
      policy("refund_reach", "lot_then_balance")
      buy_pack(account, pack, "txn_spent")
      spend(account, credits(500))
      {:ok, _} = refund("txn_spent", "adj_s", amount: 1_000, type: "full")
      assert balance(account) == -credits(500)

      assert Repo.all(
               from(l in AiCreditLot,
                 where: l.account_id == ^account.id,
                 select: l.remaining_micros
               )
             ) == [0]
    end

    test "with lot_only the refund takes only what is left of the refunded purchase", %{
      account: account,
      pack: pack
    } do
      policy("refund_reach", "lot_only")
      assert CreditPolicy.get("refund_reach", "test") == "lot_only"
      assert CreditPolicy.undecided("live") == ["refund_reach", "tax_category"]

      buy_pack(account, pack, "txn_spent2")
      spend(account, credits(400))
      {:ok, _} = refund("txn_spent2", "adj_s2", amount: 1_000, type: "full")
      assert balance(account) == 0

      assert Repo.get_by!(BillingTransaction, external_id: "txn_spent2").credits_reversed_micros ==
               credits(100)
    end

    test "a pack bought after the refunded one pays for the refund with lot_then_balance, and is untouched with lot_only",
         %{account: account, pack: pack} do
      policy("refund_reach", "lot_then_balance")
      buy_pack(account, pack, "txn_a")
      spend(account, credits(500))
      buy_pack(account, pack, "txn_b")
      {:ok, _} = refund("txn_a", "adj_a", amount: 1_000, type: "full")
      assert balance(account) == 0

      other = Factory.insert(:account)
      customer(other, "ctm_g")
      policy("refund_reach", "lot_only")
      order_a = order(other, pack, "credit_pack")

      {:ok, :processed} =
        notify(
          "transaction.completed",
          txn(id: "txn_c", customer: "ctm_g", order: order_a, items: [item("pri_pack", pack)])
        )

      spend(other, credits(500))
      order_b = order(other, pack, "credit_pack")

      {:ok, :processed} =
        notify(
          "transaction.completed",
          txn(id: "txn_d", customer: "ctm_g", order: order_b, items: [item("pri_pack", pack)])
        )

      {:ok, _} =
        notify(
          "adjustment.created",
          adjustment("adj_c", "txn_c", amount: 1_000, type: "full", customer: "ctm_g")
        )

      assert Ledger.balance(other.id, "test") == credits(500)
    end

    test "a refund of a subscription period that already ended", %{account: account, pro: pro} do
      start = days(-45)
      finish = days(-15)

      {:ok, :processed} =
        notify(
          "subscription.created",
          sub("sub_f", "ctm_f", price: "pri_pro", period: {start, finish}, updated_at: start)
        )

      order = order(account, pro)

      {:ok, :processed} =
        notify(
          "transaction.completed",
          txn(
            id: "txn_old",
            customer: "ctm_f",
            sub: "sub_f",
            order: order,
            items: [item("pri_pro", pro)],
            period: {start, finish}
          )
        )

      assert balance(account) == 0

      {:ok, _} = refund("txn_old", "adj_old", amount: 1_000)
      assert balance(account) == 0
      assert Repo.get_by!(BillingTransaction, external_id: "txn_old").credits_reversed_micros == 0
    end

    test "live and test both start by leaving expired credits out of a refund" do
      assert CreditPolicy.defaults("live")["refund_expired"] == "skip"
      assert CreditPolicy.defaults("test")["refund_expired"] == "skip"
    end

    test "a refund that arrives while the reach is undecided takes only what is left of its purchase, and raises the rest",
         %{account: account, pack: pack} do
      buy_pack(account, pack, "txn_und")
      spend(account, credits(400))
      buy_pack(account, pack, "txn_und_other")
      policy("refund_reach", "undecided")
      {:ok, _} = refund("txn_und", "adj_und", amount: 1_000, type: "full")

      assert balance(account) == credits(500)

      assert [%{details: %{"credits_unrecovered_micros" => left}}] =
               Repo.all(from(i in BillingIssue, where: i.kind == "refund_unrecovered"))

      assert left == credits(400)
    end

    test "with refund_expired include and lot_then_balance, credits that expired unused are taken from what is left",
         %{account: account, pro: pro, pack: pack} do
      {:ok, _} =
        Features.set_ai_credit_policy(
          %{"refund_expired" => "include", "refund_reach" => "lot_then_balance"},
          "test"
        )

      start = days(-45)
      finish = days(-15)

      {:ok, :processed} =
        notify(
          "subscription.created",
          sub("sub_g", "ctm_f", price: "pri_pro", period: {start, finish}, updated_at: start)
        )

      order = order(account, pro)

      {:ok, :processed} =
        notify(
          "transaction.completed",
          txn(
            id: "txn_old2",
            customer: "ctm_f",
            sub: "sub_g",
            order: order,
            items: [item("pri_pro", pro)],
            period: {start, finish}
          )
        )

      buy_pack(account, pack, "txn_after_old")
      {:ok, _} = refund("txn_old2", "adj_old2", amount: 2_000, type: "full")
      assert balance(account) == credits(500) - credits(1_000)
    end
  end

  describe "chargebacks" do
    test "a chargeback takes back everything granted and opens an issue; its reversal opens one and gives nothing back by itself",
         %{account: account, pack: pack} do
      buy_pack(account, pack, "txn_cb")
      {:ok, _} = refund("txn_cb", "adj_cb", action: "chargeback", type: "full", amount: 1_000)
      assert balance(account) == 0

      {:ok, _} =
        refund("txn_cb", "adj_cbr", action: "chargeback_reverse", type: "full", amount: 1_000)

      assert balance(account) == 0

      kinds =
        Repo.all(from(i in BillingIssue, where: i.external_id == "txn_cb", select: i.kind))
        |> Enum.sort()

      assert kinds == ["chargeback", "chargeback_reversed"]
    end

    test "a partial refund then a chargeback on the same payment never takes back more than was granted",
         %{account: account, pack: pack} do
      buy_pack(account, pack, "txn_both")
      buy_pack(account, pack, "txn_other")
      {:ok, _} = refund("txn_both", "adj_r", amount: 500)
      {:ok, _} = refund("txn_both", "adj_c", action: "chargeback", type: "full", amount: 1_000)
      assert balance(account) == credits(500)

      assert Repo.get_by!(BillingTransaction, external_id: "txn_both").credits_reversed_micros ==
               credits(500)
    end
  end

  test "a purchase while the balance is negative pays the debt first; lots never hold more than the balance",
       %{account: account, pack: pack} do
    policy("refund_reach", "lot_then_balance")
    buy_pack(account, pack, "txn_debt")
    spend(account, credits(500))
    {:ok, _} = refund("txn_debt", "adj_debt", amount: 1_000, type: "full")
    assert balance(account) == -credits(500)

    buy_pack(account, pack, "txn_after")
    assert balance(account) == 0

    open =
      Repo.one!(
        from(l in AiCreditLot,
          where: l.account_id == ^account.id,
          select: sum(l.remaining_micros)
        )
      )

    assert Decimal.to_integer(open) == 0

    buy_pack(account, pack, "txn_after2")

    open =
      Repo.one!(
        from(l in AiCreditLot,
          where: l.account_id == ^account.id,
          select: sum(l.remaining_micros)
        )
      )

    assert Decimal.to_integer(open) == balance(account)
    assert balance(account) == credits(500)
  end
end
