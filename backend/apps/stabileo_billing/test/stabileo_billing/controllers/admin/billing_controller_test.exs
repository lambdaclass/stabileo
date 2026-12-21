defmodule StabileoBilling.Controllers.Admin.BillingControllerTest do
  use StabileoBilling.ConnCase, async: false

  import StabileoBilling.AdminConn

  setup do
    StabileoBilling.DataCase.lab_top_ups()
  end

  alias StabileoBilling.{Checkout, Simulator}
  alias StabileoRepo.Schemas.{AdminAction, BillingPrice, BillingTransaction}

  defp buy(account, key) do
    {:ok, order, _} = Checkout.start(account, %{"price_id" => price(key).id})

    {:ok, order} =
      Simulator.pay(account, order.id, %{"card" => "4242424242424242", "country" => "AR"})

    order
  end

  describe "the billing role" do
    test "an admin without it gets 403 on every page, reads and writes alike" do
      {_admin, token} = admin_token()

      assert json_body(admin_request(:get, "/overview", %{}, token), 403)["error"] ==
               "finance_forbidden"

      assert json_body(admin_request(:get, "/export", %{}, token), 403)["error"] ==
               "finance_forbidden"

      assert json_body(admin_request(:post, "/grants", %{}, token), 403)["error"] ==
               "finance_forbidden"

      assert json_body(admin_request(:get, "/holds", %{}, token), 403)["error"] ==
               "finance_forbidden"
    end

    test "a viewer reads but cannot change anything" do
      {_admin, token} = admin_token("viewer")

      assert json_body(admin_request(:get, "/overview", %{}, token), 200)["data"]["role"] ==
               "viewer"

      assert json_body(
               admin_request(:put, "/policy", %{"policy" => %{}, "reason" => "x y z"}, token),
               403
             )["error"] == "finance_forbidden"
    end

    test "a product token or no token is 401" do
      account = Factory.insert(:account)
      assert json_body(admin_request(:get, "/overview", %{}, log_in(account)), 401)
      assert json_body(admin_request(:get, "/overview"), 401)
    end

    test "a manager gives a role with a reason, never to themselves, and it is audit-logged" do
      {admin, token} = admin_token("manager")
      other = Factory.insert(:allowed_email, email: "colleague@example.com")

      body =
        json_body(
          admin_request(
            :put,
            "/access/#{other.email}",
            %{"role" => "viewer", "reason" => "monthly close"},
            token
          ),
          200
        )

      assert body["data"] == %{"email" => "colleague@example.com", "billing_role" => "viewer"}

      assert json_body(
               admin_request(
                 :put,
                 "/access/#{admin.email}",
                 %{"role" => "viewer", "reason" => "monthly close"},
                 token
               ),
               422
             )

      assert json_body(
               admin_request(:put, "/access/#{other.email}", %{"role" => "viewer"}, token),
               422
             )["details"]["reason"]

      assert json_body(
               admin_request(
                 :put,
                 "/access/nobody@example.com",
                 %{"role" => "viewer", "reason" => "monthly close"},
                 token
               ),
               404
             )

      assert Repo.get_by!(AdminAction, action: "billing.role_set").details["reason"] ==
               "monthly close"
    end
  end

  describe "catalog" do
    test "a new price is a new version; the old one stays for the subscriptions sold on it" do
      {_admin, token} = admin_token("manager")
      pro = price("pro")

      body =
        json_body(
          admin_request(
            :post,
            "/products/#{pro.product_id}/prices",
            %{
              "currency" => "USD",
              "unit_amount" => 2_500,
              "interval" => "month",
              "credits" => 1_200,
              "credit_expiry" => "period_end",
              "reason" => "test of a new price"
            },
            token
          ),
          201
        )

      assert body["data"]["version"] == 2
      assert Repo.get!(BillingPrice, pro.id).unit_amount == 2_000
      assert price("pro").version == 2

      bad =
        admin_request(
          :post,
          "/products/#{pro.product_id}/prices",
          %{
            "currency" => "XXX",
            "unit_amount" => -1,
            "credit_expiry" => "soon",
            "reason" => "bad price"
          },
          token
        )

      details = json_body(bad, 422)["details"]
      assert details["currency"] && details["unit_amount"] && details["credit_expiry"]

      withdrawn =
        json_body(
          admin_request(
            :post,
            "/prices/#{body["data"]["id"]}/withdraw",
            %{"reason" => "back to v1"},
            token
          ),
          200
        )

      refute withdrawn["data"]["is_active"]
      assert price("pro").version == 1

      products = json_body(admin_request(:get, "/products", %{}, token), 200)["data"]
      assert length(Enum.find(products, &(&1["key"] == "pro"))["prices"]) == 2
    end
  end

  describe "money pages" do
    test "transactions, subscriptions, metrics and the export agree on one purchase" do
      {_admin, token} = admin_token("viewer")
      account = Factory.insert(:account)
      buy(account, "pro")
      buy(account, "credits_500")
      Oban.drain_queue(queue: :billing, with_scheduled: false)

      txns =
        json_body(admin_request(:get, "/transactions", %{"mode" => "test"}, token), 200)["data"]

      assert length(txns) == 2

      assert Enum.all?(
               txns,
               &(&1["account_email"] == account.email and &1["account_id"] == account.id)
             )

      [sub] =
        json_body(admin_request(:get, "/subscriptions", %{"status" => "active"}, token), 200)[
          "data"
        ]

      assert sub["plan"] == "pro"
      assert sub["account_email"] == account.email and sub["account_name"] == account.name

      metrics =
        json_body(admin_request(:get, "/metrics", %{"mode" => "test"}, token), 200)["data"]

      assert metrics["mrr"] == %{"USD" => 2_000}
      assert metrics["arr"] == %{"USD" => 24_000}
      assert metrics["paying_accounts"] == 1
      assert metrics["new_subscribers"] == 1
      assert metrics["money"]["billed"] == %{"USD" => 3_630}
      assert metrics["money"]["tax"] == %{"USD" => 630}
      assert metrics["money"]["sales"] == %{"USD" => 3_000}
      assert metrics["money"]["pack_net"] == %{"USD" => 1_000}
      assert metrics["credits"]["granted_micros"] == credits(1_500)
      assert metrics["settled"] == nil

      live = json_body(admin_request(:get, "/metrics", %{"mode" => "live"}, token), 200)["data"]
      assert live["mrr"] == %{}
      assert live["money"]["transactions"] == 0

      conn = admin_request(:get, "/export", %{"mode" => "test"}, token)
      assert conn.status == 200
      assert Plug.Conn.get_resp_header(conn, "content-type") |> hd() =~ "text/csv"

      [header | rows] =
        conn.resp_body |> String.trim_leading("\uFEFF") |> String.split("\r\n", trim: true)

      assert header =~ "date,mode,provider,row_type"
      assert length(rows) == 2
      assert Enum.any?(rows, &(&1 =~ ",AR,USD,24.20,4.20,0.00,"))

      assert json_body(
               admin_request(
                 :get,
                 "/metrics",
                 %{"from" => "2026-12-10", "to" => "2026-12-01"},
                 token
               ),
               422
             )["details"]["from"]

      today = Date.utc_today() |> Date.to_iso8601()
      day = %{"mode" => "test", "from" => today, "to" => today}

      assert json_body(admin_request(:get, "/metrics", day, token), 200)["data"]["money"][
               "billed"
             ] == %{"USD" => 3_630}
    end

    test "a refund is asked of the provider with a reason, and the credits move when it confirms" do
      {_admin, token} = admin_token("manager")
      account = Factory.insert(:account)
      buy(account, "credits_500")
      txn = Repo.one!(BillingTransaction)

      assert json_body(
               admin_request(
                 :post,
                 "/transactions/#{txn.id}/refunds",
                 %{"type" => "full"},
                 token
               ),
               422
             )["details"]["reason"]

      body =
        json_body(
          admin_request(
            :post,
            "/transactions/#{txn.id}/refunds",
            %{"type" => "full", "reason" => "asked by email"},
            token
          ),
          202
        )

      assert body["data"]["status"] == "approved"
      assert StabileoAi.Ledger.balance(account.id, "test") == 0

      assert Repo.get_by!(AdminAction, action: "billing.refund_request").details["reason"] ==
               "asked by email"

      [adj] =
        json_body(admin_request(:get, "/adjustments", %{"action" => "refund"}, token), 200)[
          "data"
        ]

      assert adj["credits_reversed_micros"] == credits(500)
    end

    test "a grant of promotional credits with an end, in test mode, is audit-logged" do
      {_admin, token} = admin_token("manager")
      account = Factory.insert(:account)
      ends = DateTime.utc_now() |> DateTime.add(7 * 86_400) |> DateTime.to_iso8601()

      body =
        json_body(
          admin_request(
            :post,
            "/grants",
            %{
              "account_id" => account.id,
              "credits" => 50,
              "origin" => "promo",
              "expires_at" => ends,
              "mode" => "test",
              "reason" => "launch week"
            },
            token
          ),
          201
        )

      assert body["data"]["kind"] == "promo_grant"
      assert StabileoAi.Ledger.balance(account.id, "test") == credits(50)
      assert StabileoAi.Ledger.balance(account.id, "live") == 0

      assert json_body(
               admin_request(
                 :post,
                 "/grants",
                 %{
                   "account_id" => account.id,
                   "credits" => 5,
                   "origin" => "gift",
                   "reason" => "x y z"
                 },
                 token
               ),
               422
             )["details"]["origin"]

      assert json_body(
               admin_request(
                 :post,
                 "/grants",
                 %{"account_id" => Ecto.UUID.generate(), "credits" => 5, "reason" => "x y z"},
                 token
               ),
               404
             )
    end

    test "the policy is checked, kept and logged" do
      {_admin, token} = admin_token("manager")

      bad =
        json_body(
          admin_request(
            :put,
            "/policy",
            %{"policy" => %{"spending_order" => "random"}, "reason" => "tuning"},
            token
          ),
          422
        )

      assert bad["details"]["spending_order"]

      ok =
        json_body(
          admin_request(
            :put,
            "/policy",
            %{"policy" => %{"welcome_expiry_days" => 30}, "reason" => "tuning"},
            token
          ),
          200
        )

      assert ok["data"]["welcome_expiry_days"] == 30
      assert StabileoAi.CreditPolicy.get("welcome_expiry_days", "test") == 30
    end

    test "issues are listed and resolved with a note, once" do
      {_admin, token} = admin_token("manager")

      {:ok, issue} =
        StabileoBilling.Issues.open(
          "simulated",
          "test",
          "amount_mismatch",
          "transaction",
          "txn_x",
          nil,
          %{}
        )

      [listed] = json_body(admin_request(:get, "/issues", %{}, token), 200)["data"]
      assert listed["kind"] == "amount_mismatch"

      assert json_body(
               admin_request(:post, "/issues/#{issue.id}/resolve", %{"note" => ""}, token),
               422
             )

      resolved =
        json_body(
          admin_request(
            :post,
            "/issues/#{issue.id}/resolve",
            %{"note" => "refunded by hand"},
            token
          ),
          200
        )

      assert resolved["data"]["status"] == "resolved"

      assert json_body(
               admin_request(:post, "/issues/#{issue.id}/resolve", %{"note" => "again"}, token),
               422
             )
    end
  end

  test "billing is switched off and on with a reason; false is a value, not a missing one" do
    {_admin, token} = admin_token("manager")

    assert json_body(
             admin_request(
               :put,
               "/enabled",
               %{"enabled" => false, "reason" => "pause the sandbox"},
               token
             ),
             200
           )["data"] == %{"enabled" => false}

    refute StabileoRepo.Features.billing_enabled?()

    assert json_body(
             admin_request(:put, "/enabled", %{"enabled" => "no", "reason" => "x y z"}, token),
             422
           )["details"]["enabled"]

    assert json_body(
             admin_request(:put, "/enabled", %{"enabled" => true, "reason" => "back on"}, token),
             200
           )["data"] == %{"enabled" => true}
  end

  test "the overview says the provider, the mode, and that live is not allowed" do
    {_admin, token} = admin_token("viewer")
    data = json_body(admin_request(:get, "/overview", %{}, token), 200)["data"]
    assert data["provider"] == "simulated"
    assert data["mode"] == "test"
    refute data["live_allowed"]
    assert data["simulator"]
    assert data["policy"]["spending_order"] == "expiring_first"
  end

  test "AI costs by operation keep reported, missing and estimated apart" do
    {_admin, token} = admin_token("viewer")
    account = Factory.insert(:account)
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    for {op, cost, status, attempt} <- [
          {"build_shed", 40_000, "reported", 0},
          {"build_shed", 60_000, "fetched", 1},
          {"chat", 0, "missing", 0}
        ] do
      Repo.insert!(%StabileoRepo.Schemas.AiRequest{
        account_id: account.id,
        provider: "openrouter",
        model: "anthropic/claude-opus-5.5",
        status: "completed",
        operation: op,
        attempt: attempt,
        work_session_id: "session-abcdef",
        input_tokens: 1_000,
        output_tokens: 1_000,
        provider_cost_micros: cost,
        cost_status: status,
        duration_ms: 1_000,
        inserted_at: now,
        updated_at: now
      })
    end

    data = json_body(admin_request(:get, "/ai-costs", %{}, token), 200)["data"]
    shed = data["by_operation"]["build_shed"]
    assert shed["requests"] == 2
    assert shed["retries"] == 1
    assert shed["cost_reported_micros"] == 100_000
    assert shed["cost_p95_micros"] == shed["cost_p99_micros"]
    assert shed["cost_p50_micros"] <= shed["cost_p95_micros"]
    chat = data["by_operation"]["chat"]
    assert chat["cost_reported_micros"] == 0
    assert chat["cost_missing_requests"] == 1
    assert chat["cost_estimated_micros"] == 50_000
    assert data["sessions"]["sessions"] == 1
    assert data["sessions"]["cost_p95_micros"] == 100_000
    assert data["funding"] == "stabileo"
  end

  describe "pairing a chargeback reversal" do
    defp adjustment!(txn, id, action, applied?) do
      %StabileoRepo.Schemas.BillingAdjustment{}
      |> StabileoRepo.Schemas.BillingAdjustment.changeset(%{
        transaction_id: txn.id,
        account_id: txn.account_id,
        provider: txn.provider,
        mode: txn.mode,
        external_id: id,
        action: action,
        type: "partial",
        status: "approved",
        currency: "USD",
        amount: 300
      })
      |> Ecto.Changeset.put_change(
        :applied_at,
        if(applied?, do: DateTime.utc_now() |> DateTime.truncate(:second))
      )
      |> Repo.insert!()
    end

    test "a viewer cannot; a manager pairs with a reason, audit-logged; a wrong chargeback is 422" do
      account = Factory.insert(:account)
      order = buy(account, "credits_500")
      txn = Repo.get_by!(BillingTransaction, external_id: order.external_id)
      cb = adjustment!(txn, "adj_pair_cb1", "chargeback", true)
      _ = adjustment!(txn, "adj_pair_cb2", "chargeback", true)
      rv = adjustment!(txn, "adj_pair_rv", "chargeback_reverse", false)

      {_viewer, viewer} = admin_token("viewer")
      path = "/adjustments/#{rv.id}/pair"

      assert json_body(
               admin_request(
                 :post,
                 path,
                 %{"chargeback_id" => cb.id, "reason" => "bank letter"},
                 viewer
               ),
               403
             )["error"] ==
               "finance_forbidden"

      {_admin, token} = admin_token("manager")

      assert json_body(admin_request(:post, path, %{"chargeback_id" => cb.id}, token), 422)[
               "details"
             ]["reason"]

      assert json_body(
               admin_request(
                 :post,
                 path,
                 %{"chargeback_id" => rv.id, "reason" => "bank letter"},
                 token
               ),
               422
             )["details"]["chargeback_id"]

      data =
        json_body(
          admin_request(
            :post,
            path,
            %{"chargeback_id" => cb.id, "reason" => "bank letter"},
            token
          ),
          200
        )["data"]

      assert data["id"] == rv.id
      assert Repo.reload!(rv).reverses_adjustment_id == cb.id
      action = Repo.get_by!(AdminAction, action: "billing.chargeback_pair")

      assert action.details["reason"] == "bank letter" and
               action.details["chargeback_id"] == cb.id
    end
  end

  describe "an account's movements" do
    test "a viewer reads them per mode with the balance and who it is; unknown accounts are 404; no role is 403" do
      account = Factory.insert(:account)
      StabileoBilling.SpendHelpers.grant(account, 25)
      {_v, viewer} = admin_token("viewer")

      body =
        json_body(
          admin_request(:get, "/accounts/#{account.id}/ledger", %{"mode" => "test"}, viewer),
          200
        )

      assert [
               %{
                 "kind" => "purchase",
                 "amount_micros" => 250_000,
                 "balance_after_micros" => 250_000
               }
             ] = body["data"]

      assert body["meta"]["account_email"] == account.email and
               body["meta"]["balance_micros"] == 250_000

      assert json_body(
               admin_request(:get, "/accounts/#{account.id}/ledger", %{"mode" => "live"}, viewer),
               200
             )["data"] == []

      assert json_body(
               admin_request(:get, "/accounts/#{Ecto.UUID.generate()}/ledger", %{}, viewer),
               404
             )["error"] == "not_found"

      assert json_body(admin_request(:get, "/accounts/not-a-uuid/ledger", %{}, viewer), 404)[
               "error"
             ] == "not_found"

      {_n, none} = admin_token()

      assert json_body(admin_request(:get, "/accounts/#{account.id}/ledger", %{}, none), 403)[
               "error"
             ] == "finance_forbidden"
    end
  end
end
