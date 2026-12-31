defmodule StabileoBilling.SalesTest do
  @moduledoc "Who may start a purchase, what the provider's price must match, and where each mode runs."

  use StabileoBilling.DataCase, async: false

  import ExUnit.CaptureLog

  alias StabileoBilling.{
    Account,
    Admin,
    Catalog,
    Checkout,
    HttpStub,
    PriceCheck,
    Sales,
    Simulator
  }

  alias StabileoRepo.{Features, SystemSettings}
  alias StabileoRepo.Schemas.{BillingOrder, BillingProviderPrice}

  @card %{"card" => "4242 4242 4242 4242", "country" => "US"}

  defp staff(role) do
    admin = Factory.insert(:admin, %{email: Factory.unique_email("sales-#{role}")})
    StabileoBilling.Access.grant!(admin.email, role)
    admin
  end

  defp close(state \\ "closed", mode \\ "test"),
    do: {:ok, _} = Features.set_billing_sales(state, mode)

  defp deploy_env(value) do
    before = System.get_env("DEPLOY_ENV")

    on_exit(fn ->
      if before, do: System.put_env("DEPLOY_ENV", before), else: System.delete_env("DEPLOY_ENV")
    end)

    System.put_env("DEPLOY_ENV", value)
  end

  defp subscribe(account) do
    {:ok, order, _} = Checkout.start(account, %{"price_id" => price("pro").id})
    {:ok, %{status: "completed"}} = Simulator.pay(account, order.id, @card)
  end

  describe "the state of sales" do
    test "real money starts closed and the sandbox open; an unknown value is closed" do
      assert Features.billing_sales("live") == "closed"
      assert Features.billing_sales("test") == "open"

      for {key, mode} <- [{"billing_sales", "live"}, {"billing_sales_test", "test"}] do
        {:ok, _} = SystemSettings.set(key, %{"value" => "yes"}, "x")
        assert Features.billing_sales(mode) == "closed"
      end
    end

    test "opening the sandbox leaves live closed" do
      close("open", "test")
      assert Features.billing_sales("live") == "closed"
      assert Sales.allowed(Factory.insert(:account), "live") == {:error, :billing_sales_closed}
    end

    test "open in live is not enough while a rule is undecided" do
      account = Factory.insert(:account)
      close("open", "live")
      assert Sales.allowed(account, "live") == {:error, :billing_policy_undecided}

      {:ok, _} = Features.set_ai_credit_policy(%{"refund_reach" => "lot_only"}, "live")
      assert Sales.allowed(account, "live") == {:error, :billing_policy_undecided}

      decided = %{"refund_reach" => "lot_only", "tax_category" => "saas"}
      {:ok, _} = Features.set_ai_credit_policy(decided, "live")
      assert Sales.allowed(account, "live") == :ok
    end

    test "with staff, only an account with a billing role buys" do
      close("staff")
      account = Factory.insert(:account)
      params = %{"price_id" => price("pro").id}
      assert Checkout.start(account, params) == {:error, :billing_sales_closed}
      refute Account.summary(account).can_buy

      for role <- ["viewer", "manager"] do
        admin = staff(role)
        assert Account.summary(admin).can_buy
        assert {:ok, %BillingOrder{status: "open"}, _} = Checkout.start(admin, params)
      end
    end
  end

  test "closed: no new checkout, reused order or plan change, while the plan, its cancellation, renewal and portal go on" do
    account = Factory.insert(:account)
    subscribe(account)
    other = Factory.insert(:account)
    params = %{"price_id" => price("pro").id}
    {:ok, open, _} = Checkout.start(other, params)

    close()

    assert Checkout.start(other, params) == {:error, :billing_sales_closed}
    assert Repo.aggregate(from(o in BillingOrder, where: o.account_id == ^other.id), :count) == 1

    studio = StabileoBilling.PaddleBuilder.studio_plan()

    assert Account.change_plan(account, %{"price_id" => studio.id}) ==
             {:error, :billing_sales_closed}

    summary = Account.summary(account)
    assert summary.plan == "pro"
    assert summary.entitlements["ai_monthly_credits"]
    assert summary.credits.balance_micros == credits(1_000)
    refute summary.can_buy

    {:ok, _} = Simulator.renew(summary.subscription.id, %{})
    assert Account.summary(account).credits.balance_micros == credits(1_000)

    assert {:ok, %{cancel_at_period_end: true}} = Account.cancel(account)
    assert {:ok, %{cancel_at_period_end: false}} = Account.reactivate(account)
    assert {:ok, _url} = Account.portal(account)
    assert {:ok, _} = Account.payment_method(account)

    assert {:ok, %{status: "completed"}} = Simulator.pay(other, open.id, @card)
    assert Account.summary(other).plan == "pro"
  end

  describe "staff" do
    test "change it with a reason, audited, and only in a mode this build writes" do
      admin = staff("manager")

      assert {:error, {:validation, %{"reason" => _}}} =
               Admin.set_sales(admin, %{"state" => "closed"})

      assert {:error, {:validation, %{"state" => _}}} =
               Admin.set_sales(admin, %{"state" => "maybe", "reason" => "a test"})

      assert {:ok, "closed"} =
               Admin.set_sales(admin, %{"state" => "closed", "reason" => "a test"})

      assert Features.billing_sales("test") == "closed"

      action =
        Repo.get_by!(StabileoRepo.Schemas.AdminAction, action: "billing.sales_set")

      assert action.details["state"] == "closed" and action.details["reason"] == "a test"

      unless StabileoBilling.live_allowed?() do
        assert Admin.set_sales(admin, %{
                 "state" => "open",
                 "mode" => "live",
                 "reason" => "a test"
               }) == {:error, :billing_live_locked}

        assert Features.billing_sales("live") == "closed"
      end
    end
  end

  describe "the provider's price" do
    setup do
      use_provider("paddle")
      pro = price("pro")

      row =
        Repo.insert!(%BillingProviderPrice{
          price_id: pro.id,
          provider: "paddle",
          mode: "test",
          external_product_id: "pro_a",
          external_price_id: "pri_a"
        })

      {:ok, pro: pro, entity: HttpStub.entity(row)}
    end

    @changes %{
      "status" => %{"status" => "archived"},
      "product_id" => %{"product_id" => "pro_b"},
      "product_status" => %{"product" => %{"status" => "archived", "tax_category" => "standard"}},
      "unit_price" => %{"unit_price" => %{"amount" => "2500", "currency_code" => "USD"}},
      "unit_price_overrides" => %{"unit_price_overrides" => [%{"country_codes" => ["AR"]}]},
      "billing_cycle" => %{"billing_cycle" => %{"interval" => "year", "frequency" => 1}},
      "trial_period" => %{"trial_period" => %{"interval" => "day", "frequency" => 14}},
      "quantity" => %{"quantity" => %{"minimum" => 1, "maximum" => 100}}
    }

    test "each field that differs stops the sale before a transaction is opened", %{
      pro: pro,
      entity: entity
    } do
      account = Factory.insert(:account)

      for {field, change} <- @changes do
        wrong = Map.merge(entity, change)
        assert PriceCheck.mismatches(pro, "pro_a", wrong, "test") == [field]
        HttpStub.put_price(fn _ -> {:ok, 200, %{"data" => wrong}} end)

        log =
          capture_log(fn ->
            assert Checkout.start(account, %{"price_id" => pro.id}) ==
                     {:error, :billing_price_mismatch}
          end)

        assert log =~ field
      end

      refute_received {:paddle_request, :post, _, _, _}
      assert Repo.aggregate(BillingOrder, :count) == 0
    end

    test "a currency other than ours, or an empty answer, differs", %{pro: pro, entity: entity} do
      euros = put_in(entity, ["unit_price", "currency_code"], "EUR")
      assert PriceCheck.mismatches(pro, "pro_a", euros, "test") == ["unit_price"]
      assert "unit_price" in PriceCheck.mismatches(pro, "pro_a", %{}, "live")
      assert "tax_mode" in PriceCheck.mismatches(pro, "pro_a", %{}, "live")
    end

    test "in live the tax is added to the price and the category is the decided one", %{
      pro: pro,
      entity: entity
    } do
      assert PriceCheck.mismatches(pro, "pro_a", entity, "live") == ["tax_category"]
      {:ok, _} = Features.set_ai_credit_policy(%{"tax_category" => "standard"}, "live")
      assert PriceCheck.mismatches(pro, "pro_a", entity, "live") == []

      for mode <- ["location", "internal", "account_setting"] do
        other = Map.put(entity, "tax_mode", mode)
        assert PriceCheck.mismatches(pro, "pro_a", other, "live") == ["tax_mode"]
      end

      {:ok, _} = Features.set_ai_credit_policy(%{"tax_category" => "saas"}, "live")
      assert PriceCheck.mismatches(pro, "pro_a", entity, "live") == ["tax_category"]
    end

    test "one that cannot be read, or a change of plan to a wrong one, does not go through", %{
      pro: pro,
      entity: entity
    } do
      account = Factory.insert(:account)
      HttpStub.put_price(fn _ -> {:ok, 503, %{}} end)

      capture_log(fn ->
        assert Checkout.start(account, %{"price_id" => pro.id}) ==
                 {:error, :billing_provider_error}

        HttpStub.put_price(fn _ -> {:ok, 200, %{"data" => Map.delete(entity, "status")}} end)

        assert Account.change_plan(account, %{"price_id" => pro.id}) ==
                 {:error, :billing_price_mismatch}
      end)

      refute_received {:paddle_request, :patch, _, _, _}
    end

    test "is checked when staff link it", %{entity: entity} do
      admin = staff("manager")
      pack = price("credits_500")

      params = %{
        "provider" => "paddle",
        "external_product_id" => "pro_pack",
        "external_price_id" => "pri_pack",
        "reason" => "a test"
      }

      assert {:error, {:validation, %{"external_price_id" => ["does not exist" <> _]}}} =
               Catalog.link_price(admin, pack.id, params)

      HttpStub.put_price(fn _ -> {:ok, 200, %{"data" => entity}} end)

      assert {:error, {:validation, %{"external_price_id" => [message]}}} =
               Catalog.link_price(admin, pack.id, params)

      assert message =~ "product_id, unit_price, billing_cycle"
      refute Repo.get_by(BillingProviderPrice, price_id: pack.id, provider: "paddle")

      right =
        Map.merge(entity, %{
          "product_id" => "pro_pack",
          "unit_price" => %{"amount" => "1000", "currency_code" => "USD"},
          "billing_cycle" => nil
        })

      HttpStub.put_price(fn _ -> {:ok, 200, %{"data" => right}} end)
      assert {:ok, %{external_price_id: "pri_pack"}} = Catalog.link_price(admin, pack.id, params)
    end

    test "is pushed with the decided category and the tax added on top" do
      admin = staff("manager")

      HttpStub.put(fn
        :post, "/products", _ -> {:ok, 201, %{"data" => %{"id" => "pro_new"}}}
        :post, "/prices", _ -> {:ok, 201, %{"data" => %{"id" => "pri_new"}}}
      end)

      pack = price("credits_1500")

      assert {:ok, %{external_price_id: "pri_new"}} =
               Catalog.push_price(admin, pack.id, StabileoBilling.Providers.Paddle, %{
                 "reason" => "a test"
               })

      assert_received {:paddle_request, :post, "/products", %{tax_category: "standard"}, _}
      assert_received {:paddle_request, :post, "/prices", body, _}
      assert body.tax_mode == "external"
      assert body.quantity == %{minimum: 1, maximum: 1}
      assert body.unit_price == %{amount: "2500", currency_code: "USD"}
    end
  end

  describe "where each mode runs" do
    @tag :capture_log
    test "production refuses the simulator and the sandbox, and says why" do
      deploy_env("prod")
      account = Factory.insert(:account)

      for name <- ["simulated", "paddle"] do
        use_provider(name)
        assert StabileoBilling.provider() == nil
        refute StabileoBilling.enabled?()
        assert Admin.overview().problem == "production does not run test payments"

        assert Checkout.start(account, %{"price_id" => price("pro").id}) ==
                 {:error, :billing_provider_unavailable}
      end

      deploy_env("staging")
      assert StabileoBilling.provider() == StabileoBilling.Providers.Paddle
      assert Admin.overview().problem == nil
    end

    test "a provider nobody knows is named as the problem" do
      use_provider("stripe")
      assert Admin.overview().problem =~ "BILLING_PROVIDER"
      use_provider(nil)
      assert Admin.overview().problem == nil
    end
  end
end
