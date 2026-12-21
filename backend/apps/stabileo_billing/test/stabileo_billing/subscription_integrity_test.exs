defmodule StabileoBilling.SubscriptionIntegrityTest do
  @moduledoc """
  One live subscription per account and mode, as the provider may not keep it: a second live
  subscription it reports is raised at once, never retried into a generic failure.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoRepo.Schemas.{BillingEvent, BillingIssue, BillingSubscription}

  @period {~U[2026-12-21 04:30:51Z], ~U[2027-01-21 04:30:51Z]}

  setup do
    use_provider("paddle")
    StabileoRepo.Clock.set(~U[2026-12-21 05:00:00Z])
    on_exit(fn -> StabileoRepo.Clock.reset() end)
    account = Factory.insert(:account)
    pro = price("pro") |> link_price("pri_si_pro")
    customer(account, "ctm_si")
    {:ok, account: account, pro: pro}
  end

  defp first(n, pro, account) do
    order = order(account, pro)

    sub("sub_si_#{n}", "ctm_si",
      price: "pri_si_pro",
      period: @period,
      updated_at: ~U[2026-12-21 04:30:52Z]
    )
    |> Map.put("custom_data", %{"order_id" => order.id})
  end

  test "a second live subscription is not stored, raised at once with what to do, and its event applied",
       %{account: a, pro: pro} do
    {:ok, :processed} = notify("subscription.created", first(1, pro, a))
    {:ok, :processed} = notify("subscription.created", first(2, pro, a), "evt_si_second")

    assert [%BillingSubscription{external_id: "sub_si_1"}] = Repo.all(BillingSubscription)
    assert Repo.get_by!(BillingEvent, external_id: "evt_si_second").status == "processed"
    [issue] = Repo.all(from(i in BillingIssue, where: i.status == "open"))
    assert issue.kind == "duplicate_subscription" and issue.external_id == "sub_si_2"
    assert issue.account_id == a.id and issue.details["others"] == ["sub_si_1"]
    assert issue.details["recovery"] =~ "Cancel and refund the extra one at the provider"
  end

  test "its paid first transaction still grants what was paid, and its later cancellation is stored",
       %{account: a, pro: pro} do
    {:ok, :processed} = notify("subscription.created", first(1, pro, a))
    second = first(2, pro, a)
    {:ok, :processed} = notify("subscription.created", second)
    order_id = second["custom_data"]["order_id"]
    order = Repo.get!(StabileoRepo.Schemas.BillingOrder, order_id)

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(
          id: "txn_si_2",
          customer: "ctm_si",
          sub: "sub_si_2",
          items: [item("pri_si_pro", pro)],
          period: @period,
          order: order,
          updated_at: ~U[2026-12-21 04:30:52Z],
          billed_at: ~U[2026-12-21 04:30:51Z]
        )
      )

    assert Ledger.balance(a.id, "test") == credits(1_000)

    {:ok, :processed} =
      notify(
        "subscription.canceled",
        sub("sub_si_2", "ctm_si",
          price: "pri_si_pro",
          status: "canceled",
          canceled_at: ~U[2026-12-21 06:00:00Z],
          updated_at: ~U[2026-12-21 06:00:00Z]
        )
      )

    assert %BillingSubscription{status: "canceled"} =
             Repo.get_by!(BillingSubscription, external_id: "sub_si_2")

    assert %BillingSubscription{status: "active"} =
             Repo.get_by!(BillingSubscription, external_id: "sub_si_1")
  end

  test "an update of the stored live subscription is never taken for a second one", %{
    account: a,
    pro: pro
  } do
    {:ok, :processed} = notify("subscription.created", first(1, pro, a))

    {:ok, :processed} =
      notify(
        "subscription.updated",
        sub("sub_si_1", "ctm_si",
          price: "pri_si_pro",
          period: @period,
          updated_at: ~U[2026-12-21 05:10:00Z]
        )
      )

    assert Repo.all(from(i in BillingIssue, where: i.status == "open")) == []
  end
end
