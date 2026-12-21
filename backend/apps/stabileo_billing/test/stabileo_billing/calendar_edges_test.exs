defmodule StabileoBilling.CalendarEdgesTest do
  @moduledoc """
  Monthly periods on the calendar's awkward days, under a clock the test sets: a period ending on
  28 February, one ending on 29 February of a leap year, the second before, the instant of and the
  second after each end; a renewal that failed and was paid days later; a renewal notified late;
  three renewals in a row. The monthly quota is replaced at each renewal and never accumulates.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoRepo.Clock

  setup do
    use_provider("paddle")
    on_exit(fn -> Clock.reset() end)
    pro = price("pro") |> link_price("pri_cal_pro")
    {:ok, pro: pro, quota: credits(price("pro").credits)}
  end

  defp fresh(n) do
    account = Factory.insert(:account)
    customer(account, "ctm_cal_#{n}")
    %{account: account, customer: "ctm_cal_#{n}", sub: "sub_cal_#{n}"}
  end

  defp spendable(c, at) do
    Clock.set(at)
    {:ok, _} = Ledger.expire_account(c.account.id, "test")
    Ledger.balance(c.account.id, "test")
  end

  defp first(c, pro, {from, to} = period) do
    Clock.set(from)

    {:ok, _} =
      notify(
        "subscription.created",
        sub(c.sub, c.customer,
          price: "pri_cal_pro",
          period: period,
          started_at: from,
          updated_at: from
        )
      )

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(
          id: "txn_#{c.sub}_0",
          customer: c.customer,
          sub: c.sub,
          items: [item("pri_cal_pro", pro)],
          period: period,
          order: order(c.account, pro),
          updated_at: from,
          billed_at: from
        )
      )
  end

  defp renewal(c, pro, {from, _to} = period, opts \\ []) do
    paid = Keyword.get(opts, :paid, from)
    Clock.set(paid)

    payload =
      txn(
        id: Keyword.get(opts, :id, "txn_#{c.sub}_#{DateTime.to_unix(from)}"),
        customer: c.customer,
        sub: c.sub,
        origin: "subscription_recurring",
        items: [item("pri_cal_pro", pro)],
        period: period,
        status: Keyword.get(opts, :status, "completed"),
        updated_at: paid,
        billed_at: paid
      )

    payload =
      if opts[:failed],
        do: Map.put(payload, "payments", [%{"status" => "error", "error_code" => "declined"}]),
        else: payload

    notify(Keyword.get(opts, :type, "transaction.completed"), payload)
  end

  test "a period ending on 28 February: whole quota a second before, none at the instant, the renewal replaces it",
       %{pro: pro, quota: n} do
    c = fresh(1)
    first(c, pro, {~U[2027-01-31 10:00:00Z], ~U[2027-02-28 10:00:00Z]})
    assert spendable(c, ~U[2027-02-28 09:59:59Z]) == n
    assert spendable(c, ~U[2027-02-28 10:00:00Z]) == 0
    {:ok, :processed} = renewal(c, pro, {~U[2027-02-28 10:00:00Z], ~U[2027-03-28 10:00:00Z]})
    assert spendable(c, ~U[2027-02-28 10:00:01Z]) == n
    assert spendable(c, ~U[2027-03-28 09:59:59Z]) == n
    assert spendable(c, ~U[2027-03-28 10:00:00Z]) == 0
  end

  test "29 February of a leap year as start and as end", %{pro: pro, quota: n} do
    c = fresh(2)
    first(c, pro, {~U[2028-01-29 00:00:00Z], ~U[2028-02-29 00:00:00Z]})
    assert spendable(c, ~U[2028-02-28 23:59:59Z]) == n
    assert spendable(c, ~U[2028-02-29 00:00:00Z]) == 0
    {:ok, :processed} = renewal(c, pro, {~U[2028-02-29 00:00:00Z], ~U[2028-03-29 00:00:00Z]})
    assert spendable(c, ~U[2028-02-29 00:00:00Z]) == n
    assert spendable(c, ~U[2028-03-29 00:00:00Z]) == 0
  end

  test "a renewal that failed grants nothing; paid four days late, it grants once and still ends with its period",
       %{pro: pro, quota: n} do
    c = fresh(3)
    first(c, pro, {~U[2027-04-30 12:00:00Z], ~U[2027-05-30 12:00:00Z]})
    second = {~U[2027-05-30 12:00:00Z], ~U[2027-06-30 12:00:00Z]}

    {:ok, _} =
      renewal(c, pro, second,
        status: "ready",
        type: "transaction.payment_failed",
        failed: true,
        id: "txn_cal_3_r"
      )

    assert spendable(c, ~U[2027-05-31 12:00:00Z]) == 0

    {:ok, :processed} = renewal(c, pro, second, paid: ~U[2027-06-03 12:00:00Z], id: "txn_cal_3_r")
    assert spendable(c, ~U[2027-06-03 12:00:01Z]) == n
    assert spendable(c, ~U[2027-06-30 11:59:59Z]) == n
    assert spendable(c, ~U[2027-06-30 12:00:00Z]) == 0

    {:ok, _} = renewal(c, pro, second, paid: ~U[2027-06-03 12:00:00Z], id: "txn_cal_3_r")

    assert Repo.aggregate(
             from(e in StabileoRepo.Schemas.AiLedgerEntry,
               where: e.account_id == ^c.account.id and e.kind == "subscription_grant"
             ),
             :count
           ) == 2
  end

  test "three renewals in a row: the quota is replaced each time, never added up", %{
    pro: pro,
    quota: n
  } do
    c = fresh(4)
    first(c, pro, {~U[2027-07-31 08:00:00Z], ~U[2027-08-31 08:00:00Z]})

    for {from, to} <- [
          {~U[2027-08-31 08:00:00Z], ~U[2027-09-30 08:00:00Z]},
          {~U[2027-09-30 08:00:00Z], ~U[2027-10-31 08:00:00Z]},
          {~U[2027-10-31 08:00:00Z], ~U[2027-11-30 08:00:00Z]}
        ] do
      {:ok, :processed} = renewal(c, pro, {from, to}, paid: DateTime.add(from, -3_600))
      assert spendable(c, DateTime.add(from, -1)) == n
      assert spendable(c, from) == n
      assert spendable(c, DateTime.add(to, -1)) == n
    end

    assert spendable(c, ~U[2027-11-30 08:00:00Z]) == 0
  end

  test "a renewal notified after its period ended grants nothing usable and never touches the next one",
       %{pro: pro, quota: n} do
    c = fresh(5)
    first(c, pro, {~U[2027-01-15 00:00:00Z], ~U[2027-02-15 00:00:00Z]})

    {:ok, :processed} =
      renewal(c, pro, {~U[2027-03-15 00:00:00Z], ~U[2027-04-15 00:00:00Z]},
        paid: ~U[2027-03-15 00:00:00Z]
      )

    {:ok, _} =
      renewal(c, pro, {~U[2027-02-15 00:00:00Z], ~U[2027-03-15 00:00:00Z]},
        paid: ~U[2027-03-20 00:00:00Z]
      )

    assert spendable(c, ~U[2027-03-20 00:00:01Z]) == n
    assert spendable(c, ~U[2027-04-14 23:59:59Z]) == n
  end
end
