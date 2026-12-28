defmodule StabileoBilling.HoldPoliciesTest do
  @moduledoc """
  The sandbox's policy for an operation in progress when the account changes under it
  (`docs/billing/spend-control.md`, "Holds while things change"): credits run out on time and are
  taken back on refund or cancellation even under an open hold, the next step runs only on what
  is really left, an authorization once given survives later limit changes and the turn of the
  month, and the ledger is conserved after every transition.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.SpendHelpers, except: [credits: 1]

  alias StabileoAi.Holds
  alias StabileoBilling.{Account, Checkout, Simulator, Spend}
  alias StabileoBilling.Providers.Simulated
  alias StabileoRepo.Clock
  alias StabileoRepo.Schemas.{AiCreditHold, BillingSubscription, BillingTransaction}

  @ok "4242 4242 4242 4242"

  setup do
    StabileoBilling.DataCase.lab_top_ups()
    {:ok, account: Factory.insert(:account)}
  end

  defp buy(account, key) do
    {:ok, order, _} = Checkout.start(account, %{"price_id" => price(key).id})
    {:ok, order} = Simulator.pay(account, order.id, %{"card" => @ok})
    order
  end

  test "a lot that expires under an open hold is gone: the hold keeps no right to it and the next step is refused",
       %{account: account} do
    now = DateTime.utc_now()
    Clock.set(now)
    grant(account, 200, %{origin: "promo", expires_at: DateTime.add(now, 600)})
    hold = reserve!(account, "conversation")
    {:ok, _} = step(account, hold, "exp-step-01")
    conserved!(account)

    Clock.set(DateTime.add(now, 601))
    {:ok, s} = Spend.summary(account)
    assert s.balance_micros == 0 and s.available_micros == 0
    assert {:error, :insufficient_credits} = step(account, hold, "exp-step-02")
    assert List.last(kinds(hold)) == "consumed"
    {:ok, closed} = Spend.close(account, hold.id, "failed")
    assert closed.status == "failed"
    conserved!(account)
  end

  test "a refund during the operation takes its credits; the hold only runs on what is left", %{
    account: account
  } do
    order = buy(account, "credits_500")
    pack = Repo.get_by!(BillingTransaction, external_id: order.external_id)
    hold = reserve!(account, "conversation")
    {:ok, _} = step(account, hold, "ref-step-01")

    {:ok, _} = Simulator.refund(pack.id, %{"type" => "full"})
    {:ok, s} = Spend.summary(account)
    assert s.balance_micros == 0 and s.available_micros == 0
    assert {:error, :insufficient_credits} = step(account, hold, "ref-step-02")
    conserved!(account)

    grant(account, 1)
    {:ok, small} = step(account, hold, "ref-step-03", body: body(hold, "corta"))
    [_ | _] = events = Holds.events(hold)
    executing = Enum.find(Enum.reverse(events), &(&1.kind == "executing"))
    assert executing.detail["bound_micros"] <= credits(1)
    assert small.charged_micros <= credits(1)
    conserved!(account)
  end

  test "a subscription cancelled during the operation ends its period's credits; pack credits still pay a step",
       %{account: account} do
    buy(account, "pro")
    buy(account, "credits_500")
    hold = reserve!(account, "build_model")
    {:ok, _} = step(account, hold, "cancel-step-1", operation: "build_shed")

    sub = Repo.get_by!(BillingSubscription, account_id: account.id)
    {:ok, _} = Simulated.cancel_subscription(sub.external_id, :immediately)
    :ok = flush()

    {:ok, s} = Spend.summary(account)
    assert s.balance_micros <= credits(500)
    assert {:ok, r} = step(account, hold, "cancel-step-2", operation: "build_shed")
    assert r.charged_micros > 0
    conserved!(account)

    poor = Factory.insert(:account)
    buy(poor, "pro")
    held = reserve!(poor, "build_model")
    sub = Repo.get_by!(BillingSubscription, account_id: poor.id)
    {:ok, _} = Simulated.cancel_subscription(sub.external_id, :immediately)
    :ok = flush()
    assert summary!(poor).balance_micros == 0

    assert {:error, :insufficient_credits} =
             step(poor, held, "cancel-step-3", operation: "build_shed")

    conserved!(poor)
  end

  test "two tabs: each intent has its own hold, both count, and a third that does not fit is refused",
       %{account: account} do
    grant(account, 300)
    tab_a = reserve!(account, "build_model")
    tab_b = reserve!(account, "chat")
    assert tab_a.id != tab_b.id
    {:ok, s} = Spend.summary(account)
    assert s.held_micros == tab_a.reserved_micros + tab_b.reserved_micros
    third = quote!(account, "build_model")
    assert third.blocked_by == "available"

    assert {:error, {:spend_refused, %{reason: "available"}}} =
             reserve(account, third, confirm: true)

    conserved!(account)
  end

  test "an operation longer than the hold's time keeps it while steps come; idle past it, the hold runs out",
       %{account: account} do
    grant(account, 1_000)
    start = DateTime.utc_now()
    Clock.set(start)
    hold = reserve!(account, "conversation")

    for {n, minutes} <- [{1, 20}, {2, 45}, {3, 70}] do
      Clock.set(DateTime.add(start, minutes * 60))
      assert {:ok, _} = step(account, hold, "long-step-#{n}", body: body(hold, "paso #{n}"))
    end

    Clock.set(DateTime.add(start, (70 + 31) * 60))
    assert {:error, :hold_closed} = step(account, hold, "long-step-4")
    hold = Repo.get!(AiCreditHold, hold.id)
    assert hold.status == "expired"
    assert List.last(kinds(hold)) == "expired"
    conserved!(account)

    born = DateTime.add(start, 3 * 3600)
    Clock.set(born)
    other = reserve!(account, "conversation")

    for n <- 1..14 do
      Clock.set(DateTime.add(born, n * 25 * 60))
      {:ok, _} = step(account, other, "cap-step-#{n}", body: body(other, "paso #{n}"))
    end

    assert Repo.get!(AiCreditHold, other.id).expires_at ==
             DateTime.add(born, Holds.max_life_s())

    Clock.set(DateTime.add(born, Holds.max_life_s() + 1))
    assert {:error, :hold_closed} = step(account, other, "cap-step-late")
    conserved!(account)
  end

  test "the turn of the month: a hold reserved in one month is charged in the next, and counts there",
       %{account: account} do
    grant(account, 1_000)

    {:ok, _} =
      Spend.set_limits(account, %{"monthly_cap_credits" => 300, "confirm_above_credits" => 500})

    Clock.set(~U[2027-01-31 23:55:00.000000Z])
    hold = reserve!(account, "conversation")
    assert summary!(account).committed_month_micros == hold.reserved_micros

    Clock.set(~U[2027-02-01 00:05:00.000000Z])
    {:ok, r} = step(account, hold, "month-step-1")
    {:ok, s} = Spend.summary(account)
    assert s.spent_month_micros == r.charged_micros
    assert s.committed_month_micros == hold.reserved_micros
    conserved!(account)
  end

  test "limits changed while a hold is open apply to new reservations only", %{account: account} do
    grant(account, 1_000)
    {:ok, _} = Spend.set_limits(account, %{"confirm_above_credits" => 500})
    hold = reserve!(account, "conversation")

    {:ok, _} =
      Spend.set_limits(account, %{
        "per_operation_cap_credits" => 20,
        "confirm_above_credits" => 500
      })

    assert {:ok, _} = step(account, hold, "limit-step-1")

    assert {:error, {:spend_refused, %{reason: "per_operation_cap"}}} =
             reserve(account, quote!(account, "conversation"))

    conserved!(account)
  end

  test "a step after the operation was cancelled or completed is refused; its replay still answers",
       %{account: account} do
    grant(account, 1_000)
    hold = reserve!(account, "conversation")
    {:ok, first} = step(account, hold, "after-step-1")
    {:ok, _} = Spend.close(account, hold.id, "cancelled")
    assert {:error, :hold_closed} = step(account, hold, "after-step-2")
    {:ok, replay} = step(account, hold, "after-step-1")
    assert replay.replayed and replay.charged_micros == first.charged_micros
    assert Repo.get!(AiCreditHold, hold.id).status == "cancelled"
    conserved!(account)
  end

  defp flush do
    {:ok, _} = Simulator.flush()
    :ok
  end

  test "the summary never shows negative available credits", %{account: account} do
    now = DateTime.utc_now()
    Clock.set(now)
    grant(account, 300, %{origin: "promo", expires_at: DateTime.add(now, 60)})
    reserve!(account, "build_model")
    Clock.set(DateTime.add(now, 61))
    {:ok, s} = Spend.summary(account)
    assert s.available_micros == 0 and s.balance_micros == 0
    assert Account.summary(account).credits.balance_micros == 0
  end
end
