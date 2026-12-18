defmodule StabileoBilling.ClockAndCancellationTest do
  @moduledoc """
  The passage of time, under a clock the test sets (`StabileoRepo.Clock`): renewals paid before
  their period starts, the moments just before, at and after each boundary, two future periods and
  plan changes, and cancellations against every order of their notifications.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.{Admin, Events}
  alias StabileoRepo.Clock

  alias StabileoRepo.Schemas.{
    AiCreditLot,
    AiLedgerEntry,
    AiScheduledGrant,
    BillingAdjustment,
    BillingEvent,
    BillingIssue,
    BillingSubscription,
    BillingTransaction
  }

  @t0 ~U[2027-03-01 12:00:00Z]
  @day 86_400

  setup do
    use_provider("paddle")
    Clock.set(@t0)
    pro = price("pro") |> link_price("pri_pro")
    pack = price("credits_500") |> link_price("pri_pack")
    studio = studio_plan() |> link_price("pri_studio")
    {:ok, pro: pro, pack: pack, studio: studio}
  end

  defp at(days, seconds \\ 0), do: DateTime.add(@t0, days * @day + seconds)

  defp fresh(n) do
    account = Factory.insert(:account)
    customer(account, "ctm_c#{n}")
    %{account: account, customer: "ctm_c#{n}", sub: "sub_c#{n}"}
  end

  defp period_txn(c, pro, {from, to}, opts \\ []) do
    origin = Keyword.get(opts, :origin, "subscription_recurring")
    order = if origin == "web", do: order(c.account, pro)

    txn(
      id: Keyword.get(opts, :id, "txn_#{c.sub}_#{DateTime.to_unix(from)}"),
      customer: c.customer,
      sub: c.sub,
      origin: origin,
      order: order,
      items: [item("pri_pro", pro)],
      period: {from, to},
      updated_at: Keyword.get(opts, :updated_at, Clock.utc_now())
    )
  end

  defp snap(c, {from, to}, opts \\ []),
    do:
      sub(
        c.sub,
        c.customer,
        Keyword.merge([price: "pri_pro", period: {from, to}, updated_at: Clock.utc_now()], opts)
      )

  defp canceled(c, at, updated),
    do:
      sub(c.sub, c.customer,
        price: "pri_pro",
        status: "canceled",
        canceled_at: at,
        updated_at: updated
      )

  defp spendable(c, now) do
    Clock.set(now)
    {:ok, _} = Ledger.expire_account(c.account.id, "test")
    Ledger.balance(c.account.id, "test")
  end

  defp waiting(c),
    do:
      Repo.aggregate(
        from(g in AiScheduledGrant,
          where: g.account_id == ^c.account.id and g.status == "scheduled"
        ),
        :count
      )

  defp retry_pending do
    for _ <- 1..3 do
      Repo.all(from(e in BillingEvent, where: e.status in ["received", "failed"], select: e.id))
      |> Enum.each(&Events.process/1)
    end
  end

  defp credits_of(n), do: credits(n)

  defp spend(c, micros) do
    {:ok, _} =
      Repo.transaction(fn ->
        {:ok, _entry, balance} =
          Ledger.post(Ledger.lock(c.account.id, "test"), "usage", -micros, %{source: "test"})

        balance
      end)
  end

  describe "a renewal paid before its period starts" do
    test "is not spendable before the boundary, replaces the current period exactly at it, and stays after",
         %{pro: pro} do
      c = fresh(1)
      p0 = {at(-10), at(20)}
      p1 = {at(20), at(50)}
      {:ok, :processed} = notify("subscription.created", snap(c, p0))
      {:ok, :processed} = notify("transaction.completed", period_txn(c, pro, p0))
      {:ok, :processed} = notify("transaction.completed", period_txn(c, pro, p1))

      assert waiting(c) == 1
      assert spendable(c, @t0) == credits_of(1_000)

      spend(c, credits_of(300))

      assert spendable(c, at(20, -1)) == credits_of(700)
      assert spendable(c, at(20)) == credits_of(1_000)
      assert waiting(c) == 0
      assert spendable(c, at(20, 1)) == credits_of(1_000)

      expiry =
        Repo.one!(
          from(e in AiLedgerEntry,
            where: e.account_id == ^c.account.id and e.kind == "expiry",
            select: e.amount_micros
          )
        )

      assert expiry == -credits_of(700)
    end

    test "two future periods, in either order, each in force only during its own time", %{
      pro: pro
    } do
      for {order, n} <- Enum.with_index([[:p1, :p2], [:p2, :p1]]) do
        c = fresh(10 + n)
        Clock.set(@t0)
        p0 = {at(-10), at(20)}
        ps = %{p1: {at(20), at(50)}, p2: {at(50), at(80)}}
        {:ok, :processed} = notify("subscription.created", snap(c, p0))
        {:ok, :processed} = notify("transaction.completed", period_txn(c, pro, p0))

        Enum.each(
          order,
          &({:ok, :processed} = notify("transaction.completed", period_txn(c, pro, ps[&1])))
        )

        assert waiting(c) == 2

        for {moment, label} <- [
              {at(0), "now"},
              {at(20, -1), "before p1"},
              {at(20), "p1 starts"},
              {at(35), "inside p1"},
              {at(50, -1), "before p2"},
              {at(50), "p2 starts"},
              {at(79), "inside p2"}
            ] do
          assert spendable(c, moment) == credits_of(1_000), "#{inspect(order)} #{label}"
        end

        assert spendable(c, at(80)) == 0

        open =
          Repo.all(
            from(l in AiCreditLot,
              where: l.account_id == ^c.account.id and l.remaining_micros > 0
            )
          )

        assert open == []
      end
    end

    test "a plan change inside a future period starts with it, never before", %{
      pro: pro,
      studio: studio
    } do
      c = fresh(2)
      p0 = {at(-10), at(20)}
      p1 = {at(20), at(50)}
      {:ok, :processed} = notify("subscription.created", snap(c, p0))
      {:ok, :processed} = notify("transaction.completed", period_txn(c, pro, p0))
      {:ok, :processed} = notify("transaction.completed", period_txn(c, pro, p1))

      up =
        txn(
          id: "txn_up_future",
          customer: c.customer,
          sub: c.sub,
          origin: "subscription_update",
          items: [item("pri_studio", studio, %{"proration" => %{"rate" => "0.66"}})],
          total: 100,
          period: {at(30), at(50)}
        )

      {:ok, :processed} = notify("transaction.completed", up)
      assert waiting(c) == 2
      assert spendable(c, at(25)) == credits_of(1_000)
      expected = div(credits_of(1_000) * 10, 30) + div(credits_of(3_000) * 20, 30)
      assert spendable(c, at(30, -1)) == credits_of(1_000)
      assert spendable(c, at(30)) == expected
    end

    test "refunded before it starts, it is closed and never posted; the current period is untouched",
         %{pro: pro} do
      c = fresh(3)
      p0 = {at(-10), at(20)}
      p1 = {at(20), at(50)}
      {:ok, :processed} = notify("subscription.created", snap(c, p0))
      {:ok, :processed} = notify("transaction.completed", period_txn(c, pro, p0))
      future = period_txn(c, pro, p1)
      {:ok, :processed} = notify("transaction.completed", future)

      {:ok, :processed} =
        notify(
          "adjustment.created",
          adjustment("adj_future", future["id"],
            amount: 2_000,
            type: "full",
            customer: c.customer
          )
        )

      assert spendable(c, @t0) == credits_of(1_000)
      assert Repo.get_by!(AiScheduledGrant, external_id: future["id"]).status == "closed"

      assert Repo.get_by!(BillingTransaction, external_id: future["id"]).credits_reversed_micros ==
               credits_of(1_000)

      assert spendable(c, at(21)) == 0
      refute Repo.exists?(from(e in AiLedgerEntry, where: e.external_id == ^future["id"]))
    end

    test "a pack bought while a period waits is spendable at once", %{pro: pro, pack: pack} do
      c = fresh(4)
      {:ok, :processed} = notify("subscription.created", snap(c, {at(-10), at(20)}))
      {:ok, :processed} = notify("transaction.completed", period_txn(c, pro, {at(20), at(50)}))
      order = order(c.account, pack, "credit_pack")

      {:ok, :processed} =
        notify(
          "transaction.completed",
          txn(
            id: "txn_pack_c4",
            customer: c.customer,
            order: order,
            items: [item("pri_pack", pack)]
          )
        )

      assert spendable(c, @t0) == credits_of(500)
      assert spendable(c, at(20)) == credits_of(1_500)
    end
  end

  describe "cancellations against every order of delivery" do
    defp cancel_events(c, pro, cancel_at, extra \\ []) do
      p0 = {at(-10), at(20)}

      [
        {"subscription.created", snap(c, p0, updated_at: at(-10))},
        {"transaction.completed",
         period_txn(c, pro, p0, origin: "web", id: "txn_first_#{c.sub}", updated_at: at(-10))}
      ] ++ extra ++ [{"subscription.canceled", canceled(c, cancel_at, at(0, 30))}]
    end

    defp deliver(c, events, order) do
      Enum.each(order, fn i ->
        {type, data} = Enum.at(events, i)
        notify(type, data)
      end)

      retry_pending()
      _ = c
    end

    defp permutations([]), do: [[]]
    defp permutations(list), do: for(x <- list, rest <- permutations(list -- [x]), do: [x | rest])

    test "an immediate cancel ends the period at its instant in every order, and nothing is granted twice",
         %{pro: pro} do
      for {order, n} <- Enum.with_index(permutations([0, 1, 2])) do
        Clock.set(@t0)
        c = fresh(100 + n)
        events = cancel_events(c, pro, at(0))
        deliver(c, events, order)

        assert spendable(c, at(0, 60)) == 0, inspect(order)
        [lot] = Repo.all(from(l in AiCreditLot, where: l.account_id == ^c.account.id))
        assert DateTime.compare(lot.expires_at, at(0)) == :eq, inspect(order)
        assert Repo.get_by!(BillingSubscription, external_id: c.sub).current_period_end == nil

        deliver(c, Enum.map(events, fn {t, d} -> {t, d} end), order)

        assert Repo.aggregate(
                 from(e in AiLedgerEntry,
                   where: e.account_id == ^c.account.id and e.kind == "subscription_grant"
                 ),
                 :count
               ) == 1
      end
    end

    test "a cancel at the period's end keeps the credits to that end in every order", %{pro: pro} do
      for {order, n} <- Enum.with_index(permutations([0, 1, 2])) do
        Clock.set(at(20))
        c = fresh(200 + n)
        deliver(c, cancel_events(c, pro, at(20)), order)
        [lot] = Repo.all(from(l in AiCreditLot, where: l.account_id == ^c.account.id))
        assert DateTime.compare(lot.expires_at, at(20)) == :eq, inspect(order)
        assert spendable(c, at(20)) == 0
      end
    end

    test "a pause then a cancel, in every order of the four notifications", %{pro: pro} do
      for {order, n} <- Enum.with_index(permutations([0, 1, 2, 3])) do
        Clock.set(@t0)
        c = fresh(300 + n)

        paused =
          sub(c.sub, c.customer,
            price: "pri_pro",
            status: "paused",
            paused_at: at(-2),
            updated_at: at(-2)
          )

        deliver(c, cancel_events(c, pro, at(0), [{"subscription.paused", paused}]), order)

        assert spendable(c, at(0, 60)) == 0, inspect(order)
        [lot] = Repo.all(from(l in AiCreditLot, where: l.account_id == ^c.account.id))
        assert DateTime.compare(lot.expires_at, at(0)) == :eq, inspect(order)
        assert Repo.get_by!(BillingSubscription, external_id: c.sub).status == "canceled"
      end
    end

    test "a pause alone keeps the credits until their original end", %{pro: pro} do
      c = fresh(5)
      p0 = {at(-10), at(20)}
      {:ok, :processed} = notify("subscription.created", snap(c, p0, updated_at: at(-10)))
      {:ok, :processed} = notify("transaction.completed", period_txn(c, pro, p0))

      paused =
        sub(c.sub, c.customer,
          price: "pri_pro",
          status: "paused",
          paused_at: at(0),
          updated_at: at(0)
        )

      {:ok, :processed} = notify("subscription.paused", paused)
      assert spendable(c, at(19)) == credits_of(1_000)
      assert spendable(c, at(20)) == 0
    end

    test "renewals and plan changes that arrive after the cancel grant nothing past its instant",
         %{pro: pro, studio: studio} do
      c = fresh(6)
      p0 = {at(-10), at(20)}
      {:ok, :processed} = notify("subscription.created", snap(c, p0, updated_at: at(-10)))
      {:ok, :processed} = notify("subscription.canceled", canceled(c, at(0), at(0, 30)))
      {:ok, :processed} = notify("transaction.completed", period_txn(c, pro, p0))
      {:ok, :processed} = notify("transaction.completed", period_txn(c, pro, {at(20), at(50)}))

      change = fn id, from ->
        txn(
          id: id,
          customer: c.customer,
          sub: c.sub,
          origin: "subscription_update",
          items: [item("pri_studio", studio)],
          total: 100,
          period: {from, at(20)}
        )
      end

      {:ok, :processed} = notify("transaction.completed", change.("txn_change_before", at(-5)))
      {:ok, :processed} = notify("transaction.completed", change.("txn_change_after", at(5)))

      assert waiting(c) == 0
      assert spendable(c, at(0, 60)) == 0
      assert spendable(c, at(30)) == 0

      for lot <- Repo.all(from(l in AiCreditLot, where: l.account_id == ^c.account.id)),
          do: assert(DateTime.compare(lot.expires_at, at(0)) != :gt)

      refute Repo.exists?(from(l in AiCreditLot, where: like(l.source_id, "%txn_change_after%")))
    end

    test "a cancel closes a renewal already waiting for its start", %{pro: pro} do
      c = fresh(7)

      {:ok, :processed} =
        notify("subscription.created", snap(c, {at(-10), at(20)}, updated_at: at(-10)))

      {:ok, :processed} = notify("transaction.completed", period_txn(c, pro, {at(20), at(50)}))
      assert waiting(c) == 1
      {:ok, :processed} = notify("subscription.canceled", canceled(c, at(0), at(0, 30)))
      assert waiting(c) == 0
      assert Repo.get_by!(AiScheduledGrant, account_id: c.account.id).close_reason == "canceled"
      assert spendable(c, at(30)) == 0
    end

    test "reconciliation after a cancel changes nothing", %{pro: pro} do
      c = fresh(8)
      events = cancel_events(c, pro, at(0))
      deliver(c, events, [2, 1, 0])
      before = spendable(c, at(1))
      {:ok, _} = StabileoBilling.Reconcile.run(StabileoBilling.Providers.Paddle, max_pages: 1)
      retry_pending()
      assert spendable(c, at(1)) == before
    end
  end

  describe "validation and stale notifications" do
    test "a claim on another account with no customer on record is an owner mismatch, not a crash",
         %{pack: pack} do
      account = Factory.insert(:account)
      other = Factory.insert(:account)
      order = order(account, pack, "credit_pack")

      data =
        txn(
          id: "txn_claim",
          customer: "ctm_unknown",
          order: order,
          items: [item("pri_pack", pack)]
        )
        |> put_in(["custom_data", "account_id"], other.id)

      assert {:ok, :processed} = notify("transaction.completed", data)
      assert Repo.one!(from(i in BillingIssue, select: i.kind)) == "owner_mismatch"
      assert Ledger.balance(account.id, "test") == 0
    end

    test "a purchase whose order opened another transaction grants nothing", %{pack: pack} do
      account = Factory.insert(:account)
      customer(account, "ctm_order")

      order =
        order(account, pack, "credit_pack")
        |> Ecto.Changeset.change(external_id: "txn_the_real_one")
        |> Repo.update!()

      assert {:ok, :processed} =
               notify(
                 "transaction.completed",
                 txn(
                   id: "txn_impostor",
                   customer: "ctm_order",
                   order: order,
                   items: [item("pri_pack", pack)]
                 )
               )

      assert Repo.one!(from(i in BillingIssue, select: i.kind)) == "order_mismatch"
      assert Ledger.balance(account.id, "test") == 0
    end

    test "an older version of a transaction after a newer one has no effect", %{pack: pack} do
      account = Factory.insert(:account)
      customer(account, "ctm_old")
      order = order(account, pack, "credit_pack")

      new =
        txn(
          id: "txn_versions",
          customer: "ctm_old",
          order: order,
          items: [item("pri_pack", pack)],
          updated_at: at(0, 10)
        )

      old =
        new
        |> Map.put("updated_at", iso(at(0)))
        |> Map.put("items", [item("pri_pack", pack, %{"quantity" => 3})])

      {:ok, :processed} = notify("transaction.completed", new)
      {:ok, :processed} = notify("transaction.completed", old)
      {:ok, :processed} = notify("transaction.paid", Map.put(old, "status", "paid"))

      assert Ledger.balance(account.id, "test") == credits_of(500)
      assert Repo.get_by!(BillingTransaction, external_id: "txn_versions").status == "completed"
      assert Repo.all(BillingIssue) == []
    end

    test "an older adjustment state after a newer one is ignored", %{pack: pack} do
      account = Factory.insert(:account)
      customer(account, "ctm_adj")
      order = order(account, pack, "credit_pack")

      {:ok, :processed} =
        notify(
          "transaction.completed",
          txn(id: "txn_adj", customer: "ctm_adj", order: order, items: [item("pri_pack", pack)])
        )

      rejected =
        adjustment("adj_v", "txn_adj",
          amount: 1_000,
          type: "full",
          status: "rejected",
          at: at(0, 20),
          customer: "ctm_adj"
        )

      approved_old =
        adjustment("adj_v", "txn_adj",
          amount: 1_000,
          type: "full",
          status: "approved",
          at: at(0, 10),
          customer: "ctm_adj"
        )

      {:ok, :processed} = notify("adjustment.updated", rejected)
      {:ok, :processed} = notify("adjustment.updated", approved_old)

      assert Ledger.balance(account.id, "test") == credits_of(500)
      assert Repo.get_by!(BillingAdjustment, external_id: "adj_v").status == "rejected"
    end
  end

  describe "chargeback reversals, after review" do
    setup do
      {admin, _token} = StabileoBilling.ConnCase.admin_token("manager")
      {:ok, admin: admin}
    end

    test "staff give the credits back once, traced; without a reversal on record nothing moves",
         %{pack: pack, admin: admin} do
      account = Factory.insert(:account)
      customer(account, "ctm_cb")
      order = order(account, pack, "credit_pack")

      {:ok, :processed} =
        notify(
          "transaction.completed",
          txn(id: "txn_cb3", customer: "ctm_cb", order: order, items: [item("pri_pack", pack)])
        )

      {:ok, :processed} =
        notify(
          "adjustment.created",
          adjustment("adj_cb3", "txn_cb3",
            amount: 1_000,
            type: "full",
            action: "chargeback",
            customer: "ctm_cb"
          )
        )

      assert Ledger.balance(account.id, "test") == 0
      cb = Repo.get_by!(BillingAdjustment, external_id: "adj_cb3")

      assert {:error, {:validation, %{"adjustment" => ["has no reversal of it on record"]}}} =
               Admin.restore_chargeback(admin, cb.id, %{"reason" => "card issuer reversed it"})

      {:ok, :processed} =
        notify(
          "adjustment.created",
          adjustment("adj_cb3r", "txn_cb3",
            amount: 1_000,
            type: "full",
            action: "chargeback_reverse",
            customer: "ctm_cb"
          )
        )

      assert Ledger.balance(account.id, "test") == 0

      {:ok, restored} =
        Admin.restore_chargeback(admin, cb.id, %{"reason" => "card issuer reversed it"})

      assert restored.credits_restored_micros == credits_of(500)

      {:ok, again} =
        Admin.restore_chargeback(admin, cb.id, %{"reason" => "card issuer reversed it"})

      assert again.restored_at == restored.restored_at
      assert Ledger.balance(account.id, "test") == credits_of(500)

      entry = Repo.one!(from(e in AiLedgerEntry, where: e.kind == "chargeback_reversal"))
      assert entry.admin_id == admin.id and entry.external_id == "adj_cb3"
      assert Repo.get_by!(BillingTransaction, external_id: "txn_cb3").credits_reversed_micros == 0

      assert Repo.aggregate(
               from(a in StabileoRepo.Schemas.AdminAction,
                 where: a.action == "billing.chargeback_restore"
               ),
               :count
             ) == 2
    end

    test "restoring a live chargeback is refused while live is locked", %{admin: admin} do
      account = Factory.insert(:account)

      txn =
        Repo.insert!(%BillingTransaction{
          account_id: account.id,
          provider: "paddle",
          mode: "live",
          external_id: "txn_live_cb",
          kind: "credit_pack",
          status: "completed",
          total: 1_000
        })

      adj =
        Repo.insert!(%BillingAdjustment{
          transaction_id: txn.id,
          account_id: account.id,
          provider: "paddle",
          mode: "live",
          external_id: "adj_live_cb",
          action: "chargeback",
          type: "full",
          status: "approved",
          amount: 1_000
        })

      assert {:error, :billing_live_locked} =
               Admin.restore_chargeback(admin, adj.id, %{"reason" => "card issuer reversed it"})
    end
  end
end
