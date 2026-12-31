defmodule StabileoBilling.LiveBuildTest do
  @moduledoc """
  The build that allows real money, against a scripted Paddle with made-up keys: what it takes for
  a sale to open, and a subscriber's whole life in `live`. Excluded unless compiled with
  `BILLING_LIVE_BUILD=1` (`make test.backend.live-billing`), as every other test runs the locked build.
  """

  use StabileoBilling.ConnCase, async: false

  import ExUnit.CaptureLog
  import StabileoBilling.AdminConn
  import StabileoBilling.PaddleBuilder, except: [customer: 2, order: 2, order: 3, link_price: 2]

  alias StabileoAi.Ledger
  alias StabileoBilling.{Account, Admin, Checkout, HttpStub, Reconcile}
  alias StabileoBilling.Providers.Paddle
  alias StabileoRepo.Features

  alias StabileoRepo.Schemas.{
    BillingAdjustment,
    BillingEvent,
    BillingOrder,
    BillingProviderPrice,
    BillingTransaction
  }

  @moduletag :live_build
  @moduletag :capture_log

  setup do
    config = Application.get_env(:stabileo_billing, :config)
    before = System.get_env("DEPLOY_ENV")

    on_exit(fn ->
      Application.put_env(:stabileo_billing, :config, config)
      if before, do: System.put_env("DEPLOY_ENV", before), else: System.delete_env("DEPLOY_ENV")
    end)

    System.put_env("DEPLOY_ENV", "prod")
    paddle([])

    for {key, external} <- [{"pro", "pri_pro"}, {"credits_500", "pri_500"}] do
      Repo.insert!(%BillingProviderPrice{
        price_id: price(key).id,
        provider: "paddle",
        mode: "live",
        external_product_id: "pro_" <> external,
        external_price_id: external
      })
    end

    HttpStub.put(&answer/3)
    {:ok, account: Factory.insert(:account), pro: price("pro"), pack: price("credits_500")}
  end

  defp paddle(changes) do
    live = [
      environment: "live",
      api_key: "pdl_live_apikey_made-up-for-tests",
      client_token: "live_made_up",
      webhook_secret: secret()
    ]

    config =
      Application.get_env(:stabileo_billing, :config)
      |> Keyword.merge(provider: "paddle", paddle: Keyword.merge(live, changes))

    Application.put_env(:stabileo_billing, :config, config)
  end

  defp answer(:post, "/customers", %{custom_data: %{account_id: id}}),
    do: {:ok, 201, %{"data" => %{"id" => customer_of(id)}}}

  defp answer(:post, "/transactions", %{custom_data: %{order_id: id}}) do
    {:ok, 201,
     %{
       "data" => %{
         "id" => txn_of(id),
         "checkout" => %{"url" => "https://stabileo.com/app?_ptxn=" <> txn_of(id)}
       }
     }}
  end

  defp answer(:post, "/customers/" <> _, _),
    do: {:ok, 201, %{"data" => %{"urls" => %{"general" => %{"overview" => "https://p.invalid"}}}}}

  defp answer(:get, "/subscriptions/sub_1/update-payment-method-transaction", _),
    do: {:ok, 200, %{"data" => %{"id" => "txn_card", "checkout" => %{"url" => "https://c"}}}}

  defp answer(:post, "/subscriptions/sub_1/cancel", %{effective_from: "next_billing_period"}) do
    change = %{"action" => "cancel", "effective_at" => iso(days(30)), "resume_at" => nil}
    {:ok, 200, %{"data" => snapshot(Process.get(:customer), scheduled: change)}}
  end

  defp answer(_method, _path, _body), do: {:ok, 404, %{"error" => %{"code" => "not_found"}}}

  defp customer_of(account_id), do: "ctm_" <> String.slice(account_id, 0, 8)
  defp txn_of(order_id), do: "txn_" <> String.slice(order_id, 0, 8)

  defp decide(category \\ "standard") do
    policy = %{"refund_reach" => "lot_only", "tax_category" => category}
    {:ok, _} = Features.set_ai_credit_policy(policy, "live")
  end

  defp open_sales do
    decide()
    {:ok, _} = Features.set_billing_sales("open", "live")
  end

  defp start(account, price), do: Checkout.start(account, %{"price_id" => price.id})

  defp snapshot(customer, opts),
    do: sub("sub_1", customer, [price: "pri_pro", period: {days(0), days(30)}] ++ opts)

  defp paid(account, order, price, external, opts \\ []) do
    txn(
      [
        id: order.external_id,
        customer: customer_of(account.id),
        order: order,
        items: [item(external, price)]
      ] ++ opts
    )
  end

  defp subscribe(account, pro) do
    {:ok, order, _} = start(account, pro)
    Process.put(:customer, customer_of(account.id))
    period = {days(0), days(30)}

    {:ok, :processed} =
      notify("subscription.created", snapshot(customer_of(account.id), period: period))

    bought = paid(account, order, pro, "pri_pro", sub: "sub_1", period: period)
    {:ok, :processed} = notify("transaction.completed", bought)
    order
  end

  defp buy_pack(account, pack) do
    {:ok, order, _} = start(account, pack)

    {:ok, :processed} =
      notify("transaction.completed", paid(account, order, pack, "pri_500"))

    Repo.reload!(order)
  end

  defp balance(account, mode \\ "live"), do: Ledger.balance(account.id, mode)

  defp spend(account, n) do
    {:ok, _} =
      Repo.transaction(fn ->
        {:ok, _, _} =
          Ledger.post(Ledger.lock(account.id, "live"), "usage", -credits(n), %{note: "test"})
      end)
  end

  describe "what a sale needs" do
    test "keys, switch and catalog in place sell nothing until sales open and the rules are decided",
         %{account: account, pro: pro} do
      assert StabileoBilling.live_allowed?()
      assert StabileoBilling.enabled?()
      assert StabileoBilling.mode() == "live"
      assert Admin.overview().sales == %{test: "open", live: "closed"}
      assert Admin.overview().live_undecided == ["refund_reach", "tax_category"]

      assert start(account, pro) == {:error, :billing_sales_closed}
      {:ok, _} = Features.set_billing_sales("open", "live")
      assert start(account, pro) == {:error, :billing_policy_undecided}
      refute_received {:paddle_request, _, _, _, _}

      decide()
      assert {:ok, %{mode: "live", status: "open"}, client} = start(account, pro)
      assert client == %{provider: "paddle", environment: "live", client_token: "live_made_up"}
    end

    test "over HTTP a closed sale is a 409 and the page is told; a manager opens it to staff first",
         %{account: account, pro: pro} do
      {admin, admin_token} = admin_token("manager")
      token = log_in(account)
      body = %{"price_id" => pro.id}

      assert json_body(request(:post, "/checkout", body, token), 409)["error"] ==
               "billing_sales_closed"

      refute json_body(request(:get, "/account", %{}, token), 200)["data"]["can_buy"]

      policy = %{
        "policy" => %{"refund_reach" => "lot_only", "tax_category" => "standard"},
        "mode" => "live",
        "reason" => "decided by the owner"
      }

      json_body(admin_request(:put, "/policy", policy, admin_token), 200)
      sales = %{"state" => "staff", "mode" => "live", "reason" => "controlled test"}

      assert json_body(admin_request(:put, "/sales", sales, admin_token), 200)["data"] ==
               %{"state" => "staff"}

      assert json_body(request(:post, "/checkout", body, token), 409)["error"] ==
               "billing_sales_closed"

      assert {:ok, %{mode: "live"}, _} = start(admin, pro)

      {_viewer, viewer} = admin_token("viewer")

      assert json_body(admin_request(:put, "/sales", %{sales | "state" => "open"}, viewer), 403)[
               "error"
             ] == "finance_forbidden"

      assert Features.billing_sales("live") == "staff"
    end

    test "a price taxed otherwise than the offer says, or in another category, is not sold", %{
      account: account,
      pro: pro
    } do
      open_sales()

      for change <- [
            &Map.put(&1, "tax_mode", "location"),
            &put_in(&1, ["product", "tax_category"], "saas"),
            &put_in(&1, ["unit_price", "amount"], "2001")
          ] do
        HttpStub.put_price(fn entity -> {:ok, 200, %{"data" => change.(entity)}} end)
        assert start(account, pro) == {:error, :billing_price_mismatch}
      end

      refute_received {:paddle_request, :post, "/transactions", _, _}
    end

    test "a product is not created while its tax category is undecided" do
      {admin, _} = admin_token("manager")
      pack = price("credits_1500")

      push = fn ->
        StabileoBilling.Catalog.push_price(admin, pack.id, Paddle, %{"reason" => "x y"})
      end

      assert push.() == {:error, :billing_policy_undecided}
      decide("saas")

      HttpStub.put(fn
        :post, "/products", _ -> {:ok, 201, %{"data" => %{"id" => "pro_new"}}}
        :post, "/prices", _ -> {:ok, 201, %{"data" => %{"id" => "pri_new"}}}
      end)

      assert {:ok, %{mode: "live"}} = push.()
      assert_received {:paddle_request, :post, "/products", %{tax_category: "saas"}, _}
    end

    test "mixed environments, partial keys and any deployment but production do not run", %{
      account: account,
      pro: pro
    } do
      open_sales()

      cases = [
        {[api_key: "pdl_sdbx_apikey_x"], "PADDLE_API_KEY"},
        {[client_token: "test_x"], "PADDLE_CLIENT_TOKEN"},
        {[api_key: nil], "PADDLE_API_KEY"},
        {[client_token: nil], "PADDLE_CLIENT_TOKEN"},
        {[webhook_secret: nil], "PADDLE_WEBHOOK_SECRET"},
        {[environment: "production"], "PADDLE_ENVIRONMENT"},
        {[environment: "sandbox"], "PADDLE_API_KEY"},
        {[environment: "sandbox", api_key: "pdl_sdbx_apikey_x", client_token: "test_x"],
         "production does not run test payments"}
      ]

      for {changes, problem} <- cases do
        paddle(changes)
        assert Admin.overview().problem =~ problem
        assert start(account, pro) == {:error, :billing_provider_unavailable}
      end

      paddle([])

      for env <- [nil, "staging", "production"] do
        if env, do: System.put_env("DEPLOY_ENV", env), else: System.delete_env("DEPLOY_ENV")
        assert Admin.overview().problem =~ "only in production"
        assert start(account, pro) == {:error, :billing_provider_unavailable}
      end

      refute_received {:paddle_request, _, _, _, _}
    end
  end

  describe "a subscriber in live" do
    setup do
      open_sales()
      :ok
    end

    test "buys, runs out, tops up; the sandbox balance is never touched", %{
      account: account,
      pro: pro,
      pack: pack
    } do
      assert start(account, pack) == {:error, :billing_plan_required}
      order = subscribe(account, pro)
      assert Repo.reload!(order).status == "completed"
      assert balance(account) == credits(1_000)

      assert start(account, pack) ==
               {:error, {:billing_top_up_not_allowed, "included_credits_left"}}

      spend(account, 1_000)
      buy_pack(account, pack)
      assert balance(account) == credits(500)
      assert balance(account, "test") == 0
      assert start(account, pro) == {:error, :billing_already_subscribed}
    end

    test "a notification repeated, late or badly signed changes nothing twice", %{
      account: account,
      pro: pro
    } do
      {:ok, order, _} = start(account, pro)
      period = {days(0), days(30)}
      txn = paid(account, order, pro, "pri_pro", sub: "sub_1", period: period)

      {:ok, _} = notify("transaction.completed", txn, "evt_paid")
      {:ok, _} = notify("transaction.completed", txn, "evt_paid")
      {:ok, _} = notify("transaction.completed", txn, "evt_paid_again")
      {:ok, _} = notify("subscription.created", snapshot(customer_of(account.id), []))

      stale =
        snapshot(customer_of(account.id), status: "past_due", updated_at: days(-1))

      {:ok, _} = notify("subscription.updated", stale)
      assert balance(account) == credits(1_000)
      assert %{plan: "pro", subscription: %{status: "active"}} = Account.summary(account)
      assert Repo.aggregate(from(e in BillingEvent, where: e.mode == "live"), :count) == 4

      paddle(webhook_secret: "pdl_ntfset_of_another_environment")

      assert {:error, :invalid_signature} =
               notify("transaction.completed", %{txn | "id" => "txn_forged"})

      assert Repo.aggregate(BillingTransaction, :count) == 1
    end

    test "closing sales stops purchases; renewal, cancellation, card, portal and credits go on",
         %{
           account: account,
           pro: pro,
           pack: pack
         } do
      subscribe(account, pro)
      spend(account, 1_000)
      {:ok, _} = Features.set_billing_sales("closed", "live")

      assert start(account, pack) == {:error, :billing_sales_closed}
      assert start(Factory.insert(:account), pro) == {:error, :billing_sales_closed}

      next = {days(30), days(60)}

      renewal =
        txn(
          id: "txn_renewal",
          customer: customer_of(account.id),
          sub: "sub_1",
          origin: "subscription_recurring",
          items: [item("pri_pro", pro)],
          period: next
        )

      {:ok, :processed} = notify("transaction.completed", renewal)

      assert %{status: "completed", credits_granted_micros: granted} =
               Repo.get_by!(BillingTransaction, external_id: "txn_renewal")

      assert granted == credits(1_000)

      assert {:ok, %{url: "https://c", client_token: "live_made_up"}} =
               Account.payment_method(account)

      assert {:ok, "https://p.invalid"} = Account.portal(account)
      assert {:ok, %{cancel_at_period_end: true, status: "active"}} = Account.cancel(account)
      summary = Account.summary(account)
      assert summary.plan == "pro" and summary.entitlements["ai_monthly_credits"]
      refute summary.can_buy
    end

    test "with the cancellation scheduled and the quota used, the plan rule still sells a pack and flags it",
         %{account: account, pro: pro, pack: pack} do
      subscribe(account, pro)
      {:ok, _} = Account.cancel(account)
      spend(account, 1_000)
      assert %{top_up: top_up} = Account.summary(account)
      assert top_up.allowed and top_up.pending_decisions == ["top_up_while_canceling"]
      buy_pack(account, pack)
      assert balance(account) == credits(500)
    end

    test "a partial refund takes its share and a full one what is left, never below zero", %{
      account: account,
      pro: pro,
      pack: pack
    } do
      subscribe(account, pro)
      spend(account, 1_000)
      order = buy_pack(account, pack)
      spend(account, 100)

      refund = fn id, cents, type ->
        {:ok, _} =
          notify(
            "adjustment.created",
            adjustment(id, order.external_id,
              amount: cents,
              type: type,
              customer: customer_of(account.id)
            )
          )
      end

      refund.("adj_half", 500, "partial")
      assert balance(account) == credits(150)
      refund.("adj_rest", 500, "partial")
      assert balance(account) == 0

      txn = Repo.get_by!(BillingTransaction, external_id: order.external_id)
      assert txn.refunded_amount == 1_000
      assert txn.credits_reversed_micros == credits(400)
      assert Repo.aggregate(from(a in BillingAdjustment, where: a.mode == "live"), :count) == 2
      assert Account.summary(account).plan == "pro"
    end

    test "a payment whose notification never came is found by reconciliation, with sales closed",
         %{account: account, pro: pro, pack: pack} do
      subscribe(account, pro)
      spend(account, 1_000)
      {:ok, order, _} = start(account, pack)
      {:ok, _} = Features.set_billing_sales("closed", "live")

      event = %{
        "event_id" => "evt_lost",
        "event_type" => "transaction.completed",
        "occurred_at" => iso(DateTime.utc_now()),
        "notification_id" => "ntf_lost",
        "data" => paid(account, order, pack, "pri_500")
      }

      HttpStub.put(fn
        :get, "/events?" <> _, _ ->
          {:ok, 200, %{"data" => [event], "meta" => %{}}}

        :get, "/transactions?" <> _, _ ->
          {:ok, 200, %{"data" => [event["data"]], "meta" => %{}}}

        :get, "/subscriptions/sub_1", _ ->
          {:ok, 200, %{"data" => snapshot(customer_of(account.id), [])}}

        _, _, _ ->
          {:ok, 404, %{}}
      end)

      capture_log(fn -> for _ <- 1..2, do: Reconcile.run() end)
      assert balance(account) == credits(500)
      assert Repo.get!(BillingOrder, order.id).status == "completed"
    end
  end
end
