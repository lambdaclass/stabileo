defmodule StabileoBilling.Controllers.Admin.LiveIsolationTest do
  @moduledoc """
  While this build refuses real money, staff tools read live data but never change it: grants,
  policy, refunds, cancellations and price links in mode live are refused before anything is
  written, and a change that names no mode goes to test.
  """

  use StabileoBilling.ConnCase, async: false

  import StabileoBilling.AdminConn

  alias StabileoAi.{CreditPolicy, Ledger}
  alias StabileoRepo.Schemas.{AdminAction, AiLedgerEntry, BillingSubscription, BillingTransaction}

  setup do
    {admin, token} = admin_token("manager")
    {:ok, admin: admin, token: token, account: Factory.insert(:account)}
  end

  defp live_rows(account) do
    txn =
      Repo.insert!(%BillingTransaction{
        account_id: account.id,
        provider: "paddle",
        mode: "live",
        external_id: "txn_live_1",
        kind: "credit_pack",
        status: "completed",
        total: 1_000,
        currency: "USD"
      })

    sub =
      Repo.insert!(%BillingSubscription{
        account_id: account.id,
        provider: "paddle",
        mode: "live",
        external_id: "sub_live_1",
        status: "active"
      })

    {txn, sub}
  end

  defp audit_count, do: Repo.aggregate(AdminAction, :count)

  test "a live grant is refused and writes nothing; the same grant without a mode lands in test",
       %{token: token, account: account} do
    before = audit_count()

    params = %{
      "account_id" => account.id,
      "credits" => 50,
      "reason" => "goodwill for an outage",
      "origin" => "compensation"
    }

    body = json_body(admin_request(:post, "/grants", Map.put(params, "mode", "live"), token), 403)
    assert body["error"] == "billing_live_locked"
    assert Ledger.balance(account.id, "live") == 0
    assert Repo.aggregate(AiLedgerEntry, :count) == 0
    assert audit_count() == before

    assert json_body(admin_request(:post, "/grants", params, token), 201)["data"]["kind"] ==
             "compensation"

    assert Ledger.balance(account.id, "test") == credits(50)
    assert Ledger.balance(account.id, "live") == 0
  end

  test "an unknown mode is a validation error", %{token: token, account: account} do
    params = %{"account_id" => account.id, "credits" => 5, "reason" => "x y z", "mode" => "prod"}
    body = json_body(admin_request(:post, "/grants", params, token), 422)
    assert body["details"]["mode"] == ["is invalid"]
  end

  test "the credit policy changed from billing is the sandbox's; live keeps its own", %{
    token: token
  } do
    live = %{
      "policy" => %{"welcome_expiry_days" => 7},
      "reason" => "try a shorter welcome",
      "mode" => "live"
    }

    assert json_body(admin_request(:put, "/policy", live, token), 403)["error"] ==
             "billing_live_locked"

    sandbox = Map.delete(live, "mode")
    json_body(admin_request(:put, "/policy", sandbox, token), 200)
    assert CreditPolicy.get("welcome_expiry_days", "test") == 7

    assert CreditPolicy.get("welcome_expiry_days", "live") ==
             CreditPolicy.defaults("live")["welcome_expiry_days"]
  end

  test "refunds and cancellations of live rows are refused before the provider is called",
       %{token: token, account: account} do
    {txn, sub} = live_rows(account)

    refund =
      admin_request(
        :post,
        "/transactions/#{txn.id}/refunds",
        %{"type" => "full", "reason" => "customer asked"},
        token
      )

    assert json_body(refund, 403)["error"] == "billing_live_locked"

    cancel =
      admin_request(
        :post,
        "/subscriptions/#{sub.id}/cancel",
        %{"immediately" => true, "reason" => "customer asked"},
        token
      )

    assert json_body(cancel, 403)["error"] == "billing_live_locked"

    refute_received {:paddle_request, _, _, _, _}
    assert Repo.reload!(sub).status == "active"
  end

  test "linking a price to a live provider price is refused", %{token: token} do
    params = %{
      "provider" => "paddle",
      "mode" => "live",
      "external_price_id" => "pri_live",
      "reason" => "connect live"
    }

    body = json_body(admin_request(:post, "/prices/#{price("pro").id}/link", params, token), 403)
    assert body["error"] == "billing_live_locked"
  end

  test "live data stays readable", %{token: token, account: account} do
    live_rows(account)

    [row] =
      json_body(admin_request(:get, "/transactions", %{"mode" => "live"}, token), 200)["data"]

    assert row["external_id"] == "txn_live_1"

    assert json_body(admin_request(:get, "/metrics", %{"mode" => "live"}, token), 200)["data"][
             "money"
           ]
  end

  test "a viewer is refused before the mode is looked at", %{account: account} do
    {_viewer, token} = admin_token("viewer")
    params = %{"account_id" => account.id, "credits" => 5, "reason" => "x y z", "mode" => "live"}

    assert json_body(admin_request(:post, "/grants", params, token), 403)["error"] ==
             "finance_forbidden"
  end

  test "the AI admin's grant keeps crediting real balances, whatever mode it is sent", %{
    admin: admin,
    account: account
  } do
    {:ok, entry} =
      Ledger.admin_grant(admin, account.id, %{
        "amount_micros" => 1_000,
        "note" => "support",
        "mode" => "test"
      })

    assert entry.mode == "live"
    assert Ledger.balance(account.id, "live") == 1_000
    assert Ledger.balance(account.id, "test") == 0
  end
end
