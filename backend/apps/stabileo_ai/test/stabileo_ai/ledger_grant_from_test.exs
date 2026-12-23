defmodule StabileoAi.LedgerGrantFromTest do
  @moduledoc "Grants from a start: what is created, what is waiting, and what a conflict leaves out."

  use StabileoRepo.DataCase, async: false

  alias StabileoAi.Ledger
  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.AiScheduledGrant

  @lot %{
    origin: "subscription",
    source_type: "billing_subscription_period",
    source_id: "simulated:sub_l:1:2"
  }

  defp grant(account, starts_at) do
    {:ok, result} =
      Repo.transaction(fn ->
        account.id
        |> Ledger.lock("live")
        |> Ledger.grant_from("subscription_grant", 1_000, starts_at, %{
          source: "billing:simulated",
          external_id: "txn_l",
          lot: @lot
        })
      end)

    result
  end

  test "a second grant of the same lot source is reported as existing and creates nothing" do
    account = Factory.insert(:account)
    later = DateTime.add(DateTime.utc_now(), 3_600)
    assert {:ok, :scheduled, _} = grant(account, later)
    assert {:ok, :exists, _} = grant(account, later)
    assert Repo.aggregate(AiScheduledGrant, :count) == 1
  end

  test "an annulled waiting grant still counts as granted" do
    account = Factory.insert(:account)
    {:ok, :scheduled, _} = grant(account, DateTime.add(DateTime.utc_now(), 3_600))
    Repo.one!(AiScheduledGrant) |> List.wrap() |> Ledger.close_scheduled("refunded")
    assert Ledger.granted?("live", @lot.source_type, @lot.source_id)
    assert Ledger.balance(account.id, "live") == 0
  end
end
