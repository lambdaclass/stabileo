defmodule StabileoBilling.TemporalOrderTest do
  @moduledoc """
  Periods, renewals, plan changes, cancellations and pauses arriving late, twice, or in any order,
  through Paddle's notifications as Paddle shapes them.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.{Events, Periods}

  alias StabileoRepo.Schemas.{
    AiCreditLot,
    AiLedgerEntry,
    BillingEvent,
    BillingIssue,
    BillingSubscription,
    BillingTransaction
  }

  setup do
    use_provider("paddle")
    pro = price("pro") |> link_price("pri_pro")
    pack = price("credits_500") |> link_price("pri_pack")
    {:ok, pro: pro, pack: pack}
  end

  defp fresh(n) do
    account = Factory.insert(:account)
    customer(account, "ctm_#{n}")
    %{account: account, customer: "ctm_#{n}", sub: "sub_#{n}"}
  end

  defp first(c, pro, {from, to}) do
    order = order(c.account, pro)

    txn(
      id: "txn_#{c.sub}_first",
      customer: c.customer,
      sub: c.sub,
      origin: "web",
      order: order,
      items: [item("pri_pro", pro)],
      period: {from, to},
      updated_at: from
    )
  end

  defp renewal(c, pro, {from, to}) do
    txn(
      id: "txn_#{c.sub}_#{DateTime.to_unix(from)}",
      customer: c.customer,
      sub: c.sub,
      origin: "subscription_recurring",
      items: [item("pri_pro", pro)],
      period: {from, to},
      updated_at: from
    )
  end

  defp snapshot(c, {from, to}, extra \\ []),
    do:
      sub(
        c.sub,
        c.customer,
        Keyword.merge([price: "pri_pro", period: {from, to}, updated_at: from], extra)
      )

  defp period_lots(account) do
    Repo.all(
      from(l in AiCreditLot,
        where: l.account_id == ^account.id and l.source_type == ^Periods.source(),
        order_by: l.source_id
      )
    )
  end

  defp open_credits(account), do: Ledger.balance(account.id, "test")

  @p0 {-70, -40}
  @p1 {-40, -10}
  @p2 {-10, 20}

  @anchor DateTime.truncate(DateTime.utc_now(), :second)

  defp p({a, b}), do: {DateTime.add(@anchor, a * 86_400), DateTime.add(@anchor, b * 86_400)}

  describe "renewals arriving out of order" do
    test "a late renewal of an earlier period never ends a later period, and its own credits are never usable",
         %{pro: pro} do
      c = fresh(1)
      {:ok, :processed} = notify("subscription.created", snapshot(c, p(@p2)))
      {:ok, :processed} = notify("transaction.completed", renewal(c, pro, p(@p2)))
      assert open_credits(c.account) == credits(1_000)

      {:ok, :processed} = notify("transaction.completed", renewal(c, pro, p(@p1)))

      assert open_credits(c.account) == credits(1_000)
      [late, current] = period_lots(c.account)
      assert current.remaining_micros == credits(1_000)
      assert DateTime.compare(current.expires_at, DateTime.utc_now()) == :gt
      assert late.remaining_micros == 0
      {start2, _} = p(@p2)
      assert DateTime.compare(late.expires_at, start2) != :gt

      expired =
        Repo.one!(
          from(e in AiLedgerEntry,
            where: e.account_id == ^c.account.id and e.kind == "expiry",
            select: sum(e.amount_micros)
          )
        )

      assert Decimal.to_integer(expired) == -credits(1_000)
    end

    test "every order of the first purchase, two renewals and two snapshots ends in the same state",
         %{pro: pro} do
      events = fn c ->
        [
          {"transaction.completed", first(c, pro, p(@p0))},
          {"transaction.completed", renewal(c, pro, p(@p1))},
          {"transaction.completed", renewal(c, pro, p(@p2))},
          {"subscription.updated", snapshot(c, p(@p1))},
          {"subscription.updated", snapshot(c, p(@p2))}
        ]
      end

      outcomes =
        for {order, n} <- Enum.with_index(permutations(Enum.to_list(0..4))) do
          c = fresh(1_000 + n)

          {:ok, :processed} =
            notify(
              "subscription.created",
              snapshot(c, p(@p0)) |> Map.put("updated_at", iso(days(-80)))
            )

          list = events.(c)

          Enum.each(order, fn i ->
            {type, data} = Enum.at(list, i)
            notify(type, data)
          end)

          retry_pending()

          sub = Repo.get_by!(BillingSubscription, external_id: c.sub)
          lots = period_lots(c.account)

          {open_credits(c.account), length(lots), Enum.map(lots, & &1.remaining_micros),
           sub.current_period_start == elem(p(@p2), 0)}
        end

      assert Enum.uniq(outcomes) == [{credits(1_000), 3, [0, 0, credits(1_000)], true}]
    end

    test "a renewal delivered again with another event id, or replayed after its period ended, grants nothing more",
         %{pro: pro} do
      c = fresh(2)
      {:ok, :processed} = notify("subscription.created", snapshot(c, p(@p1)))
      {:ok, :processed} = notify("transaction.completed", renewal(c, pro, p(@p1)))
      {:ok, :processed} = notify("transaction.completed", renewal(c, pro, p(@p2)))
      assert open_credits(c.account) == credits(1_000)

      for _ <- 1..3 do
        notify("transaction.completed", renewal(c, pro, p(@p1)))
        notify("transaction.completed", renewal(c, pro, p(@p2)))
      end

      assert open_credits(c.account) == credits(1_000)

      assert Repo.aggregate(from(l in AiCreditLot, where: l.account_id == ^c.account.id), :count) ==
               2
    end

    test "credit packs survive renewals in any order", %{pro: pro, pack: pack} do
      for {order, n} <-
            Enum.with_index([
              [:pack, :r1, :r2],
              [:r2, :pack, :r1],
              [:r1, :r2, :pack],
              [:r2, :r1, :pack]
            ]) do
        c = fresh(200 + n)
        {:ok, :processed} = notify("subscription.created", snapshot(c, p(@p1)))
        buy_pack = order(c.account, pack, "credit_pack")

        steps = %{
          pack:
            txn(
              id: "txn_pack_#{n}",
              customer: c.customer,
              order: buy_pack,
              items: [item("pri_pack", pack)]
            ),
          r1: renewal(c, pro, p(@p1)),
          r2: renewal(c, pro, p(@p2))
        }

        Enum.each(order, &notify("transaction.completed", steps[&1]))
        assert open_credits(c.account) == credits(1_500), "order #{inspect(order)}"
      end
    end

    test "deliveries of the same renewal at once have one effect", %{pro: pro} do
      c = fresh(3)
      {:ok, :processed} = notify("subscription.created", snapshot(c, p(@p2)))
      data = renewal(c, pro, p(@p2))
      parent = self()

      1..6
      |> Enum.map(fn _ ->
        Task.async(fn ->
          Ecto.Adapters.SQL.Sandbox.allow(Repo, parent, self())
          notify("transaction.completed", data)
        end)
      end)
      |> Enum.each(&Task.await(&1, 15_000))

      retry_pending()
      assert open_credits(c.account) == credits(1_000)

      assert Repo.aggregate(
               from(e in AiLedgerEntry,
                 where: e.account_id == ^c.account.id and e.kind == "subscription_grant"
               ),
               :count
             ) == 1
    end
  end

  describe "plan changes in one period" do
    setup %{pro: pro} do
      studio = studio_plan() |> link_price("pri_studio")
      c = fresh(4)
      start = days(-10)
      finish = days(20)
      {:ok, :processed} = notify("subscription.created", snapshot(c, {start, finish}))
      {:ok, :processed} = notify("transaction.completed", renewal(c, pro, {start, finish}))
      {:ok, c: c, studio: studio, start: start, finish: finish}
    end

    defp change(c, id, external, price, at, finish) do
      txn(
        id: id,
        customer: c.customer,
        sub: c.sub,
        origin: "subscription_update",
        items: [
          item(external, price, %{
            "proration" => %{
              "rate" => "0.5",
              "billing_period" => %{"starts_at" => iso(at), "ends_at" => iso(finish)}
            }
          })
        ],
        total: 100,
        period: {at, finish},
        updated_at: at
      )
    end

    test "an upgrade and a downgrade grant the same credits whichever is applied first",
         %{c: c, studio: studio, pro: pro, start: start, finish: finish} do
      up = change(c, "txn_up", "pri_studio", studio, DateTime.add(start, 5 * 86_400), finish)
      down = change(c, "txn_down", "pri_pro", pro, DateTime.add(start, 10 * 86_400), finish)

      expected =
        Periods.owed(
          [
            {start, credits(1_000)},
            {DateTime.add(start, 5 * 86_400), credits(3_000)},
            {DateTime.add(start, 10 * 86_400), credits(1_000)}
          ],
          start,
          finish
        )

      assert expected == div(credits(1_000) * 5, 30) + div(credits(3_000) * 25, 30)

      {:ok, :processed} = notify("transaction.completed", down)
      assert open_credits(c.account) == credits(1_000)
      {:ok, :processed} = notify("transaction.completed", up)
      assert open_credits(c.account) == expected

      notify("transaction.completed", up)
      notify("transaction.completed", down)
      assert open_credits(c.account) == expected
    end

    test "the same changes applied in the other order reach the same total",
         %{c: c, studio: studio, pro: pro, start: start, finish: finish} do
      up = change(c, "txn_up", "pri_studio", studio, DateTime.add(start, 5 * 86_400), finish)
      down = change(c, "txn_down", "pri_pro", pro, DateTime.add(start, 10 * 86_400), finish)
      {:ok, :processed} = notify("transaction.completed", up)
      {:ok, :processed} = notify("transaction.completed", down)
      assert open_credits(c.account) == div(credits(1_000) * 5, 30) + div(credits(3_000) * 25, 30)
    end

    test "a downgrade alone takes nothing back", %{c: c, pro: pro, start: start, finish: finish} do
      {:ok, :processed} =
        notify(
          "transaction.completed",
          change(c, "txn_down", "pri_pro", pro, DateTime.add(start, 3 * 86_400), finish)
        )

      assert open_credits(c.account) == credits(1_000)
    end

    test "a change before its period's own renewal waits for it", %{studio: studio, pro: pro} do
      c = fresh(5)
      {start, finish} = p(@p2)
      {:ok, :processed} = notify("subscription.created", snapshot(c, {start, finish}))

      up =
        change(c, "txn_early_up", "pri_studio", studio, DateTime.add(start, 5 * 86_400), finish)

      assert {:ok, :queued} = notify("transaction.completed", up)
      assert open_credits(c.account) == 0

      {:ok, :processed} = notify("transaction.completed", renewal(c, pro, {start, finish}))
      retry_pending()

      assert open_credits(c.account) == div(credits(1_000) * 5, 30) + div(credits(3_000) * 25, 30)
    end

    test "a change transaction with two plan items takes the subscription's; none it can tell apart raises an issue",
         %{c: c, studio: studio, pro: pro, start: start, finish: finish} do
      at = DateTime.add(start, 5 * 86_400)

      both =
        change(c, "txn_both", "pri_studio", studio, at, finish)
        |> Map.put("items", [item("pri_pro", pro), item("pri_studio", studio)])

      {:ok, :processed} = notify("transaction.completed", both)
      assert Repo.get_by!(BillingTransaction, external_id: "txn_both").price_id == pro.id

      {:ok, :processed} =
        notify(
          "subscription.updated",
          snapshot(c, {start, finish}, price: "pri_other", updated_at: DateTime.utc_now())
        )

      other = Map.put(both, "id", "txn_both_2")
      {:ok, :processed} = notify("transaction.completed", other)

      assert Repo.one!(
               from(i in BillingIssue, where: i.external_id == "txn_both_2", select: i.kind)
             ) == "ambiguous_items"
    end
  end

  describe "cancellations and pauses as Paddle sends them" do
    test "an immediate cancel ends the period's credits; Paddle's null period is kept as null", %{
      pro: pro
    } do
      c = fresh(6)
      {start, finish} = p(@p2)
      {:ok, :processed} = notify("subscription.created", snapshot(c, {start, finish}))
      {:ok, :processed} = notify("transaction.completed", renewal(c, pro, {start, finish}))
      now = DateTime.utc_now()

      {:ok, :processed} =
        notify(
          "subscription.canceled",
          sub(c.sub, c.customer,
            price: "pri_pro",
            status: "canceled",
            canceled_at: now,
            updated_at: now
          )
        )

      saved = Repo.get_by!(BillingSubscription, external_id: c.sub)
      assert saved.status == "canceled"
      assert saved.current_period_start == nil and saved.current_period_end == nil
      assert open_credits(c.account) == 0
    end

    test "a cancel at the period's end leaves the period's credits until then", %{pro: pro} do
      c = fresh(7)
      {start, finish} = p(@p2)
      {:ok, :processed} = notify("subscription.created", snapshot(c, {start, finish}))
      {:ok, :processed} = notify("transaction.completed", renewal(c, pro, {start, finish}))

      scheduled = %{"action" => "cancel", "effective_at" => iso(finish), "resume_at" => nil}

      {:ok, :processed} =
        notify(
          "subscription.updated",
          snapshot(c, {start, finish}, scheduled: scheduled, updated_at: DateTime.utc_now())
        )

      saved = Repo.get_by!(BillingSubscription, external_id: c.sub)
      assert saved.cancel_at_period_end
      assert open_credits(c.account) == credits(1_000)

      {:ok, :processed} =
        notify(
          "subscription.updated",
          snapshot(c, {start, finish}, updated_at: DateTime.add(DateTime.utc_now(), 1))
        )

      refute Repo.get_by!(BillingSubscription, external_id: c.sub).cancel_at_period_end
      assert open_credits(c.account) == credits(1_000)
    end

    test "a cancel at what was the period's end, notified after it, does not count as immediate",
         %{pro: pro} do
      c = fresh(8)
      {start, finish} = p(@p2)
      {:ok, :processed} = notify("subscription.created", snapshot(c, {start, finish}))
      {:ok, :processed} = notify("transaction.completed", renewal(c, pro, {start, finish}))

      {:ok, :processed} =
        notify(
          "subscription.canceled",
          sub(c.sub, c.customer,
            price: "pri_pro",
            status: "canceled",
            canceled_at: finish,
            updated_at: DateTime.utc_now()
          )
        )

      assert open_credits(c.account) == credits(1_000)
    end

    test "a cancel delivered before the subscription was created, then the older snapshots, stays canceled",
         %{pro: pro} do
      c = fresh(9)
      {start, finish} = p(@p2)
      now = DateTime.utc_now()

      canceled =
        sub(c.sub, c.customer,
          price: "pri_pro",
          status: "canceled",
          canceled_at: now,
          updated_at: now
        )

      {:ok, :processed} = notify("subscription.canceled", canceled)
      {:ok, :processed} = notify("subscription.activated", snapshot(c, {start, finish}))
      {:ok, :processed} = notify("subscription.created", snapshot(c, {start, finish}))
      {:ok, :processed} = notify("transaction.completed", renewal(c, pro, {start, finish}))

      assert Repo.get_by!(BillingSubscription, external_id: c.sub).status == "canceled"
    end

    test "a pause keeps no period and a late active snapshot does not undo it; resuming starts a new period",
         %{pro: pro} do
      c = fresh(10)
      {start, finish} = p(@p2)
      {:ok, :processed} = notify("subscription.created", snapshot(c, {start, finish}))
      {:ok, :processed} = notify("transaction.completed", renewal(c, pro, {start, finish}))
      paused_at = DateTime.utc_now()

      {:ok, :processed} =
        notify(
          "subscription.paused",
          sub(c.sub, c.customer,
            price: "pri_pro",
            status: "paused",
            paused_at: paused_at,
            updated_at: paused_at
          )
        )

      {:ok, :processed} = notify("subscription.updated", snapshot(c, {start, finish}))
      saved = Repo.get_by!(BillingSubscription, external_id: c.sub)
      assert saved.status == "paused"
      assert saved.current_period_end == nil

      resumed = DateTime.add(paused_at, 60)
      new_period = {resumed, DateTime.add(resumed, 30 * 86_400)}

      {:ok, :processed} =
        notify("subscription.resumed", snapshot(c, new_period, updated_at: resumed))

      {:ok, :processed} = notify("transaction.completed", renewal(c, pro, new_period))
      assert open_credits(c.account) == credits(1_000)

      StabileoRepo.Clock.set(DateTime.add(resumed, 1))
      {:ok, _} = Ledger.expire_account(c.account.id, "test")
      assert open_credits(c.account) == credits(1_000)
      assert [%{remaining_micros: 0}, %{remaining_micros: open}] = period_lots(c.account)
      assert open == credits(1_000)
    end
  end

  defp retry_pending do
    for _round <- 1..3 do
      Repo.all(from(e in BillingEvent, where: e.status in ["received", "failed"], select: e.id))
      |> Enum.each(&Events.process/1)
    end
  end

  defp permutations([]), do: [[]]
  defp permutations(list), do: for(x <- list, rest <- permutations(list -- [x]), do: [x | rest])
end
