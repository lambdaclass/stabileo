defmodule StabileoBilling.Controllers.BillingControllerTest do
  use StabileoBilling.ConnCase, async: false

  alias StabileoRepo.Schemas.{BillingEvent, BillingOrder}

  setup do
    StabileoBilling.DataCase.lab_top_ups()
    account = Factory.insert(:account)
    {:ok, account: account, token: log_in(account)}
  end

  describe "GET /config and /catalog" do
    test "say the mode is test and list the offer, without signing in" do
      body = json_body(request(:get, "/config"), 200)
      assert body["data"]["enabled"]
      assert body["data"]["mode"] == "test"
      assert body["data"]["sandbox"]
      assert body["data"]["client"] == %{"provider" => "simulated", "environment" => "simulated"}
      assert body["data"]["on_sale"] == true

      products = json_body(request(:get, "/catalog"), 200)["data"]["products"]
      assert Enum.map(products, & &1["key"]) == ["free", "pro", "credits_500", "credits_1500"]
      pro = Enum.find(products, &(&1["key"] == "pro"))
      assert pro["price"]["unit_amount"] == 2_000
      assert pro["price"]["credits"] == 1_000
      assert pro["price"]["interval"] == "month"
      assert Enum.find(products, &(&1["key"] == "free"))["price"] == nil
    end

    test "the catalog is 403 while billing is off" do
      {:ok, _} = StabileoRepo.Features.set_billing_enabled(false)
      body = json_body(request(:get, "/catalog"), 403)
      assert body["error"] == "billing_disabled"
      data = json_body(request(:get, "/config"), 200)["data"]
      refute data["enabled"]
      assert data["on_sale"] == false
    end
  end

  test "closed sales: plans stay visible, a purchase is a 409 and the account says so", %{
    token: token
  } do
    assert json_body(request(:get, "/account", %{}, token), 200)["data"]["can_buy"] == true

    for state <- ["staff", "closed"] do
      {:ok, _} = StabileoRepo.Features.set_billing_sales(state, "test")
      data = json_body(request(:get, "/config"), 200)["data"]
      assert data["enabled"] and data["on_sale"] == false
      assert json_body(request(:get, "/account", %{}, token), 200)["data"]["can_buy"] == false
      body = json_body(request(:post, "/checkout", %{"price_id" => price("pro").id}, token), 409)
      assert body["error"] == "billing_sales_closed"
    end
  end

  describe "GET /account" do
    test "shows the plan, the credits by origin and the shape of a subscription", %{
      account: account,
      token: token
    } do
      {:ok, order, _} = StabileoBilling.Checkout.start(account, %{"price_id" => price("pro").id})
      {:ok, _} = StabileoBilling.Simulator.pay(account, order.id, %{"card" => "4242424242424242"})

      data = json_body(request(:get, "/account", %{}, token), 200)["data"]
      assert data["plan"] == "pro"
      assert data["sandbox"]
      assert data["credits"]["balance_micros"] == credits(1_000)
      assert data["credits"]["by_origin"]["subscription"] == credits(1_000)
      assert [%{"origin" => "subscription", "expires_at" => _}] = data["credits"]["expiring"]
      assert data["live_credits"]["balance_micros"] == 0

      assert Map.keys(data["subscription"]) |> Enum.sort() ==
               ~w(account_id cancel_at_period_end canceled_at current_period_end current_period_start external_id id mode plan price provider started_at status)

      history = json_body(request(:get, "/account/credits", %{}, token), 200)
      assert [%{"kind" => "subscription_grant", "amount_micros" => amount}] = history["data"]
      assert amount == credits(1_000)

      [txn] = json_body(request(:get, "/account/transactions", %{}, token), 200)["data"]
      assert txn["product"] == "pro"
      assert txn["total"] == 2_000

      receipt = json_body(request(:get, "/transactions/#{txn["id"]}/receipt", %{}, token), 200)
      assert receipt["data"]["url"] =~ "billing=history&receipt="
    end

    test "is 401 signed out" do
      assert json_body(request(:get, "/account"), 401)["error"]
    end
  end

  describe "POST /checkout" do
    test "opens an order and answers how to show the checkout", %{token: token} do
      body =
        json_body(
          request(:post, "/checkout", %{"price_id" => price("credits_500").id}, token),
          201
        )

      assert body["data"]["order"]["status"] == "open"
      assert body["data"]["order"]["checkout_url"] =~ "/app?billing=checkout&txn=txn_sim_"
      assert body["data"]["client"]["provider"] == "simulated"
    end

    test "422 for a price that does not exist or is withdrawn, 404 for a malformed id", %{
      token: token
    } do
      assert json_body(request(:post, "/checkout", %{"price_id" => "nope"}, token), 404)["error"] ==
               "not_found"

      pack = price("credits_500")
      Repo.update!(Ecto.Changeset.change(pack, is_active: false))
      body = json_body(request(:post, "/checkout", %{"price_id" => pack.id}, token), 422)
      assert body["details"]["price_id"] == ["is not on sale"]
    end

    test "409 when the account already has a subscription", %{account: account, token: token} do
      {:ok, order, _} = StabileoBilling.Checkout.start(account, %{"price_id" => price("pro").id})
      {:ok, _} = StabileoBilling.Simulator.pay(account, order.id, %{"card" => "4242424242424242"})
      body = json_body(request(:post, "/checkout", %{"price_id" => price("pro").id}, token), 409)
      assert body["error"] == "billing_already_subscribed"
    end

    test "401 signed out, 403 with billing off", %{token: token} do
      assert json_body(request(:post, "/checkout", %{"price_id" => price("pro").id}), 401)
      {:ok, _} = StabileoRepo.Features.set_billing_enabled(false)

      assert json_body(request(:post, "/checkout", %{"price_id" => price("pro").id}, token), 403)[
               "error"
             ] == "billing_disabled"
    end
  end

  describe "the browser's return" do
    test "refresh asks the provider and never trusts what the browser says", %{
      account: account,
      token: token
    } do
      {:ok, order, _} =
        StabileoBilling.Checkout.start(account, %{"price_id" => price("credits_500").id})

      body =
        json_body(
          request(:post, "/orders/#{order.id}/refresh", %{"status" => "completed"}, token),
          200
        )

      assert body["data"]["status"] == "open"
      assert StabileoAi.Ledger.balance(account.id, "test") == 0
    end

    test "another account's order is 404", %{account: account} do
      {:ok, order, _} =
        StabileoBilling.Checkout.start(account, %{"price_id" => price("credits_500").id})

      other = log_in(Factory.insert(:account))

      assert json_body(request(:post, "/orders/#{order.id}/refresh", %{}, other), 404)["error"] ==
               "not_found"

      assert json_body(
               request(
                 :post,
                 "/simulator/orders/#{order.id}/pay",
                 %{"card" => "4242424242424242"},
                 other
               ),
               404
             )

      assert Repo.get!(BillingOrder, order.id).status == "open"
    end
  end

  describe "subscription changes" do
    test "cancel and reactivate answer the subscription; 404 without one", %{
      account: account,
      token: token
    } do
      assert json_body(request(:post, "/subscription/cancel", %{}, token), 404)["error"] ==
               "billing_no_subscription"

      {:ok, order, _} = StabileoBilling.Checkout.start(account, %{"price_id" => price("pro").id})
      {:ok, _} = StabileoBilling.Simulator.pay(account, order.id, %{"card" => "4242424242424242"})

      assert json_body(request(:post, "/subscription/cancel", %{}, token), 200)["data"][
               "cancel_at_period_end"
             ]

      refute json_body(request(:post, "/subscription/reactivate", %{}, token), 200)["data"][
               "cancel_at_period_end"
             ]

      assert json_body(request(:get, "/portal", %{}, token), 200)["data"]["url"] =~
               "billing=account"

      assert json_body(request(:post, "/subscription/payment-method", %{}, token), 200)["data"][
               "url"
             ] =~ "billing=checkout"
    end
  end

  describe "simulator" do
    test "pays a test order; spending test credits has no route of its own, it goes through a hold",
         %{account: account, token: token} do
      {:ok, order, _} =
        StabileoBilling.Checkout.start(account, %{"price_id" => price("credits_500").id})

      assert json_body(
               request(
                 :post,
                 "/simulator/orders/#{order.id}/pay",
                 %{"card" => "4242424242424242"},
                 token
               ),
               200
             )["data"]["status"] == "completed"

      assert Phoenix.Router.route_info(StabileoBilling.Router, "POST", "/simulator/consume", "") ==
               :error
    end
  end

  describe "POST /webhooks/:provider" do
    test "a bad signature is 400 and stores nothing; an unknown provider is 404" do
      conn =
        :post
        |> Plug.Test.conn("/webhooks/simulated", ~s({"event_id":"e"}))
        |> Plug.Conn.put_private(:raw_body, ~s({"event_id":"e"}))
        |> Plug.Conn.put_req_header("content-type", "application/json")
        |> Plug.Conn.put_req_header("paddle-signature", "ts=1;h1=00")
        |> StabileoBilling.Router.call(StabileoBilling.Router.init([]))

      assert json_body(conn, 400)["error"] == "invalid_signature"
      assert Repo.all(BillingEvent) == []
      assert json_body(request(:post, "/webhooks/stripe", %{}), 404)
    end

    test "a notification the database could not keep is 503, never 200, and leaves nothing" do
      Application.put_env(:stabileo_billing, :faults, %{event_store: :raise})
      on_exit(fn -> Application.delete_env(:stabileo_billing, :faults) end)

      raw =
        Jason.encode!(%{
          "event_id" => "evt_down",
          "event_type" => "customer.created",
          "occurred_at" => "2026-12-17T00:00:00Z",
          "data" => %{"id" => "ctm_w"}
        })

      header =
        StabileoBilling.Paddle.Signature.header(
          "sim_test_secret",
          System.system_time(:second),
          raw
        )

      conn =
        :post
        |> Plug.Test.conn("/webhooks/simulated", raw)
        |> Plug.Conn.put_private(:raw_body, raw)
        |> Plug.Conn.put_req_header("content-type", "application/json")
        |> Plug.Conn.put_req_header("paddle-signature", header)
        |> StabileoBilling.Router.call(StabileoBilling.Router.init([]))

      assert json_body(conn, 503)["error"] == "not_stored"
      assert Repo.all(BillingEvent) == []
      refute_enqueued(worker: StabileoBilling.Workers.ProcessEvent)
    end

    test "a signed notification is stored and answered 200" do
      raw =
        Jason.encode!(%{
          "event_id" => "evt_w",
          "event_type" => "customer.created",
          "occurred_at" => "2026-12-17T00:00:00Z",
          "data" => %{"id" => "ctm_w"}
        })

      header =
        StabileoBilling.Paddle.Signature.header(
          "sim_test_secret",
          System.system_time(:second),
          raw
        )

      conn =
        :post
        |> Plug.Test.conn("/webhooks/simulated", raw)
        |> Plug.Conn.put_private(:raw_body, raw)
        |> Plug.Conn.put_req_header("content-type", "application/json")
        |> Plug.Conn.put_req_header("paddle-signature", header)
        |> StabileoBilling.Router.call(StabileoBilling.Router.init([]))

      assert json_body(conn, 200) == %{"received" => true, "status" => "queued"}
      event = Repo.get_by!(BillingEvent, external_id: "evt_w")
      assert event.status == "received"

      assert_enqueued(
        worker: StabileoBilling.Workers.ProcessEvent,
        args: %{"event_id" => event.id}
      )

      assert :ok = perform_job(StabileoBilling.Workers.ProcessEvent, %{"event_id" => event.id})
      assert Repo.reload!(event).status == "ignored"
    end
  end
end
