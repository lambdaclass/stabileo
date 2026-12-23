defmodule StabileoBilling.RandomDeliveriesTest do
  @moduledoc """
  Random lifetimes of an account: a subscription with renewals, sometimes one paid before its
  period and sometimes an immediate cancel, credit packs and partial refunds,
  delivered in a random order, some twice, then all again. A reference written apart from billing
  says what the balance must be; the ledger must add up, live must never move, and a second full
  delivery must change nothing. Sequences come from a fixed seed.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.Events
  alias StabileoRepo.Schemas.{AiCreditLot, AiLedgerEntry, BillingEvent}

  @lifetimes 25
  @pack_credits 500
  @plan_credits 1_000

  setup do
    use_provider("paddle")
    :rand.seed(:exsss, {2026, 12, 18})

    {:ok,
     pack: price("credits_500") |> link_price("pri_pack"),
     pro: price("pro") |> link_price("pri_pro")}
  end

  defp lifetime(n, pro, pack) do
    account = Factory.insert(:account)
    customer = "ctm_rand_#{n}"
    sub_id = "sub_rand_#{n}"
    customer(account, customer)
    periods = :rand.uniform(4)
    now = DateTime.truncate(DateTime.utc_now(), :second)

    bounds =
      for k <- periods..0//-1 do
        {DateTime.add(now, -(k * 30 + 10) * 86_400), DateTime.add(now, -(k * 30 - 20) * 86_400)}
      end

    {first_from, first_to} = hd(bounds)
    order = order(account, pro)

    subscription =
      for {{from, to}, i} <- Enum.with_index(bounds) do
        {"subscription.updated",
         sub(sub_id, customer,
           price: "pri_pro",
           period: {from, to},
           updated_at: DateTime.add(from, i)
         )}
      end

    first =
      {"transaction.completed",
       txn(
         id: "txn_#{n}_0",
         customer: customer,
         sub: sub_id,
         order: order,
         items: [item("pri_pro", pro)],
         period: {first_from, first_to}
       )}

    renewals =
      for {{from, to}, i} <- bounds |> Enum.with_index() |> Enum.drop(1) do
        {"transaction.completed",
         txn(
           id: "txn_#{n}_#{i}",
           customer: customer,
           sub: sub_id,
           origin: "subscription_recurring",
           items: [item("pri_pro", pro)],
           period: {from, to}
         )}
      end

    packs =
      for p <- 1..:rand.uniform(4)//1, p <= 3 do
        id = "txn_#{n}_pack_#{p}"

        refunds =
          for r <- 1..(:rand.uniform(4) - 1)//1,
              do: {"adj_#{n}_#{p}_#{r}", 50 + :rand.uniform(500)}

        {id, refunds}
      end

    pack_events =
      Enum.flat_map(packs, fn {id, refunds} ->
        buy =
          {"transaction.completed",
           txn(
             id: id,
             customer: customer,
             order: order(account, pack, "credit_pack"),
             items: [item("pri_pack", pack)]
           )}

        [
          buy
          | for(
              {adj, amount} <- refunds,
              do: {"adjustment.created", adjustment(adj, id, amount: amount, customer: customer)}
            )
        ]
      end)

    {_last_from, last_to} = List.last(bounds)

    future =
      if :rand.uniform(2) == 1,
        do: [
          {"transaction.completed",
           txn(
             id: "txn_#{n}_future",
             customer: customer,
             sub: sub_id,
             origin: "subscription_recurring",
             items: [item("pri_pro", pro)],
             period: {last_to, DateTime.add(last_to, 30 * 86_400)}
           )}
        ],
        else: []

    canceled? = :rand.uniform(3) == 1

    cancel =
      if canceled?,
        do: [
          {"subscription.canceled",
           sub(sub_id, customer,
             price: "pri_pro",
             status: "canceled",
             canceled_at: DateTime.add(now, -:rand.uniform(5) * 86_400),
             updated_at: DateTime.add(now, 60)
           )}
        ],
        else: []

    events =
      Enum.map(
        [{"subscription.created", elem(hd(subscription), 1)}] ++
          subscription ++ [first] ++ renewals ++ future ++ cancel ++ pack_events,
        &with_id/1
      )

    %{account: account, events: events, expected: expected(packs, canceled?)}
  end

  defp with_id({type, data}),
    do: {"evt_" <> Integer.to_string(System.unique_integer([:positive])), type, data}

  defp expected(packs, canceled?) do
    per_pack = @pack_credits * StabileoBilling.credit_micros()

    taken = for {_id, refunds} <- packs, do: taken_back(per_pack, refunds)

    plan = if canceled?, do: 0, else: @plan_credits * StabileoBilling.credit_micros()
    plan + length(packs) * per_pack - Enum.sum(taken)
  end

  defp taken_back(per_pack, refunds) do
    amounts = Enum.map(refunds, &elem(&1, 1))

    if Enum.sum(amounts) >= 1_000,
      do: per_pack,
      else: Enum.sum(Enum.map(amounts, &div(per_pack * &1, 1_000)))
  end

  defp deliver(events) do
    events
    |> Enum.flat_map(fn e -> if :rand.uniform(4) == 1, do: [e, e], else: [e] end)
    |> Enum.shuffle()
    |> Enum.each(fn {id, type, data} -> notify(type, data, id) end)

    for _round <- 1..4 do
      Repo.all(from(e in BillingEvent, where: e.status in ["received", "failed"], select: e.id))
      |> Enum.each(&Events.process/1)
    end
  end

  defp ledger_sum(account, mode) do
    Repo.one(
      from(e in AiLedgerEntry,
        where: e.account_id == ^account.id and e.mode == ^mode,
        select: coalesce(sum(e.amount_micros), 0)
      )
    )
    |> then(&if(is_struct(&1, Decimal), do: Decimal.to_integer(&1), else: &1))
  end

  defp open_lots(account) do
    Repo.one(
      from(l in AiCreditLot,
        where: l.account_id == ^account.id and l.mode == "test",
        select: coalesce(sum(l.remaining_micros), 0)
      )
    )
    |> then(&if(is_struct(&1, Decimal), do: Decimal.to_integer(&1), else: &1))
  end

  test "any order, any duplicates: the balance the reference says, a ledger that adds up, live untouched",
       %{pro: pro, pack: pack} do
    for n <- 1..@lifetimes do
      life = lifetime(n, pro, pack)
      deliver(life.events)
      balance = Ledger.balance(life.account.id, "test")

      assert balance == life.expected, "lifetime #{n}"
      assert ledger_sum(life.account, "test") == balance
      assert open_lots(life.account) == max(balance, 0)
      assert Ledger.balance(life.account.id, "live") == 0
      assert ledger_sum(life.account, "live") == 0

      entries =
        Repo.aggregate(from(e in AiLedgerEntry, where: e.account_id == ^life.account.id), :count)

      deliver(Enum.map(life.events, fn {_id, type, data} -> with_id({type, data}) end))
      assert Ledger.balance(life.account.id, "test") == balance, "lifetime #{n} replayed"

      assert Repo.aggregate(
               from(e in AiLedgerEntry, where: e.account_id == ^life.account.id),
               :count
             ) == entries
    end
  end
end
