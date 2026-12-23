defmodule StabileoBilling.OneSubscriptionTest do
  @moduledoc """
  An account pays for one subscription: opening a plan's checkout cancels the unpaid ones before
  it, and a second subscription that is paid all the same is kept, canceled and raised for staff.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoBilling.{Checkout, HttpStub, Simulator}
  alias StabileoBilling.Workers.CancelDuplicate

  alias StabileoRepo.Schemas.{
    BillingIssue,
    BillingOrder,
    BillingSimulatedEntity,
    BillingSubscription,
    BillingTransaction
  }

  @card %{"card" => "4242 4242 4242 4242"}

  defp older(order, seconds) do
    at = DateTime.utc_now() |> DateTime.add(-seconds) |> DateTime.truncate(:second)
    order |> Ecto.Changeset.change(inserted_at: at) |> Repo.update!()
  end

  defp status(order), do: Repo.get!(BillingOrder, order.id).status

  describe "opening another checkout for a plan" do
    setup do
      {:ok, account: Factory.insert(:account), pro: price("pro")}
    end

    test "cancels the unpaid one at the provider, which then takes no payment", %{
      account: account,
      pro: pro
    } do
      {:ok, first, _} = Checkout.start(account, %{"price_id" => pro.id})
      older(first, 3_600)
      {:ok, second, _} = Checkout.start(account, %{"price_id" => pro.id})

      refute second.id == first.id
      assert status(first) == "canceled"
      assert status(second) == "open"

      entity = Repo.get_by!(BillingSimulatedEntity, external_id: first.external_id)
      assert entity.data["status"] == "canceled"

      assert {:error, _} = Simulator.pay(account, first.id, @card)
      assert {:ok, _} = Simulator.pay(account, second.id, @card)
      assert Repo.aggregate(BillingSubscription, :count) == 1
    end

    test "an unpaid credit pack stays open", %{account: account, pro: pro} do
      StabileoBilling.DataCase.lab_top_ups()
      {:ok, pack, _} = Checkout.start(account, %{"price_id" => price("credits_500").id})
      {:ok, _plan, _} = Checkout.start(account, %{"price_id" => pro.id})
      assert status(pack) == "open"
    end
  end

  describe "with Paddle" do
    setup do
      use_provider("paddle")
      pro = price("pro") |> link_price("pri_pro")
      account = Factory.insert(:account)
      customer(account, "ctm_one")
      {:ok, account: account, pro: pro}
    end

    defp opened(account, pro, id) do
      order(account, pro)
      |> Ecto.Changeset.change(external_id: id)
      |> Repo.update!()
      |> older(3_600)
    end

    test "the old checkout is canceled with the status alone", %{account: account, pro: pro} do
      old = opened(account, pro, "txn_old")

      HttpStub.put(fn
        :patch, "/transactions/txn_old", _ ->
          {:ok, 200, %{"data" => %{"id" => "txn_old", "status" => "canceled"}}}

        :post, "/transactions", _ ->
          {:ok, 201,
           %{"data" => %{"id" => "txn_new", "checkout" => %{"url" => "https://x/?_ptxn=txn_new"}}}}
      end)

      {:ok, order, _} = Checkout.start(account, %{"price_id" => pro.id})
      assert order.external_id == "txn_new"
      assert status(old) == "canceled"

      assert_received {:paddle_request, :patch, "/transactions/txn_old", %{status: "canceled"}, _}
    end

    test "nothing new is opened when the old one was already paid", %{account: account, pro: pro} do
      old = opened(account, pro, "txn_old")

      HttpStub.put(fn
        :patch, _, _ ->
          {:ok, 400, %{"error" => %{"code" => "transaction_immutable"}}}

        :get, "/transactions/txn_old" <> _, _ ->
          {:ok, 200,
           %{
             "data" =>
               txn(
                 id: "txn_old",
                 customer: "ctm_one",
                 status: "paid",
                 order: old,
                 items: [item("pri_pro", pro)]
               )
           }}
      end)

      assert {:error, :billing_already_subscribed} =
               Checkout.start(account, %{"price_id" => pro.id})

      refute_received {:paddle_request, :post, "/transactions", _, _}
      assert Repo.aggregate(BillingOrder, :count) == 1
      assert Repo.get_by!(BillingTransaction, external_id: "txn_old").status == "paid"
    end

    test "a checkout canceled earlier stays canceled when the new one cannot be opened", %{
      account: account,
      pro: pro
    } do
      old = opened(account, pro, "txn_old")

      HttpStub.put(fn
        :patch, _, _ -> {:ok, 200, %{"data" => %{"id" => "txn_old", "status" => "canceled"}}}
        :post, _, _ -> {:ok, 500, %{}}
      end)

      assert {:error, :billing_provider_error} = Checkout.start(account, %{"price_id" => pro.id})
      assert status(old) == "canceled"
      assert Repo.aggregate(BillingOrder, :count) == 1
    end

    test "a second subscription is saved, raised once and canceled; the first stays", %{
      account: account
    } do
      period = {days(-1), days(29)}

      {:ok, :processed} =
        notify(
          "subscription.created",
          sub("sub_a", "ctm_one", price: "pri_pro", period: period, started_at: days(-1))
        )

      second = sub("sub_b", "ctm_one", price: "pri_pro", period: period, started_at: days(0))
      {:ok, :processed} = notify("subscription.created", second)

      assert Repo.get_by!(BillingSubscription, external_id: "sub_b").account_id == account.id

      assert [%{external_id: "sub_b", account_id: owner, details: details}] =
               Repo.all(from(i in BillingIssue, where: i.kind == "duplicate_subscription"))

      assert owner == account.id
      assert details["kept"] == "sub_a" and details["action"] =~ "refund"

      HttpStub.put(fn :post, "/subscriptions/sub_b/cancel", _ ->
        now = DateTime.utc_now()

        {:ok, 200,
         %{
           "data" =>
             sub("sub_b", "ctm_one",
               price: "pri_pro",
               status: "canceled",
               canceled_at: now,
               updated_at: now
             )
         }}
      end)

      duplicate = Repo.get_by!(BillingSubscription, external_id: "sub_b")
      assert_enqueued(worker: CancelDuplicate, args: %{subscription_id: duplicate.id})
      assert :ok = perform_job(CancelDuplicate, %{subscription_id: duplicate.id})

      assert_received {:paddle_request, :post, "/subscriptions/sub_b/cancel",
                       %{effective_from: "immediately"}, _}

      assert Repo.reload!(duplicate).status == "canceled"
      assert Repo.get_by!(BillingSubscription, external_id: "sub_a").status == "active"
    end

    test "the older one is kept when its notification arrives last" do
      period = {days(-1), days(29)}

      for {id, started} <- [{"sub_new", days(0)}, {"sub_old", days(-1)}] do
        {:ok, :processed} =
          notify(
            "subscription.created",
            sub(id, "ctm_one", price: "pri_pro", period: period, started_at: started)
          )
      end

      assert [%{external_id: "sub_new"}] =
               Repo.all(from(i in BillingIssue, where: i.kind == "duplicate_subscription"))

      kept = Repo.get_by!(BillingSubscription, external_id: "sub_old")
      assert :ok = perform_job(CancelDuplicate, %{subscription_id: kept.id})
      refute_received {:paddle_request, :post, _, _, _}
    end

    test "a cancel the provider refuses is tried again", %{account: _account} do
      period = {days(-1), days(29)}

      for {id, started} <- [{"sub_a", days(-1)}, {"sub_b", days(0)}] do
        notify(
          "subscription.created",
          sub(id, "ctm_one", price: "pri_pro", period: period, started_at: started)
        )
      end

      duplicate = Repo.get_by!(BillingSubscription, external_id: "sub_b")
      HttpStub.put(fn _, _, _ -> {:ok, 500, %{}} end)
      assert {:error, _} = perform_job(CancelDuplicate, %{subscription_id: duplicate.id})
      assert Repo.reload!(duplicate).status == "active"
    end
  end

  describe "a plan's payment before it completes" do
    setup do
      use_provider("paddle")
      pro = price("pro") |> link_price("pri_pro")
      account = Factory.insert(:account)
      customer(account, "ctm_early")
      {:ok, account: account, pro: pro}
    end

    test "raises nothing while Paddle has not named the subscription yet", %{
      account: account,
      pro: pro
    } do
      order = order(account, pro)

      for status <- ["ready", "paid"] do
        {:ok, :processed} =
          notify(
            "transaction." <> status,
            txn(
              id: "txn_early",
              status: status,
              customer: "ctm_early",
              order: order,
              items: [item("pri_pro", pro)]
            )
          )
      end

      assert Repo.all(BillingIssue) == []
      row = Repo.get_by!(BillingTransaction, external_id: "txn_early")
      assert row.kind == "subscription_first" and row.credits_granted_micros == 0
      assert status(order) == "open"

      {:ok, :processed} =
        notify(
          "transaction.completed",
          txn(
            id: "txn_early",
            customer: "ctm_early",
            sub: "sub_early",
            order: order,
            items: [item("pri_pro", pro)],
            period: {days(0), days(30)}
          )
        )

      assert Repo.all(BillingIssue) == []
      assert Repo.reload!(row).credits_granted_micros == credits(1_000)
      assert status(order) == "completed"
    end

    test "a plan paid without an order of Stabileo's is still raised", %{pro: pro} do
      {:ok, :processed} =
        notify(
          "transaction.paid",
          txn(
            id: "txn_stray",
            status: "paid",
            customer: "ctm_early",
            items: [item("pri_pro", pro)]
          )
        )

      assert [%{kind: "unexpected_transaction"}] = Repo.all(BillingIssue)
    end
  end
end
