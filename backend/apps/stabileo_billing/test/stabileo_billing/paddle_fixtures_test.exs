defmodule StabileoBilling.PaddleFixturesTest do
  @moduledoc """
  Paddle's own example notifications (`test/fixtures/paddle`, see SOURCES.md) through the reader,
  the validation and fulfilment, and the simulator's entities against their shapes.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder, only: [customer: 2, notify: 3]

  alias StabileoAi.Ledger
  alias StabileoBilling.{Checkout, Simulator}
  alias StabileoBilling.Paddle.Payload
  alias StabileoBilling.Providers.Simulated

  alias StabileoRepo.Schemas.{
    BillingEvent,
    BillingIssue,
    BillingSimulatedEntity,
    BillingSubscription,
    BillingTransaction
  }

  @dir Path.expand("../fixtures/paddle", __DIR__)

  defp fixture(name), do: @dir |> Path.join(name <> ".json") |> File.read!() |> Jason.decode!()

  defp data(name), do: fixture(name)["data"]

  @transactions ~w(transaction-completed transaction-paid transaction-past-due transaction-payment-failed transaction-updated transaction-canceled)
  @subscriptions ~w(subscription-created subscription-activated subscription-updated subscription-canceled subscription-past-due subscription-paused subscription-resumed)
  @adjustments ~w(adjustment-created adjustment-updated)

  @events Path.expand("../../../../../scripts/billing-sandbox/paddle-events.json", __DIR__)

  test "the examples are exactly the events of the one list the doctor and the guide read" do
    listed = @events |> File.read!() |> Jason.decode!() |> Map.fetch!("events")

    names =
      Enum.map(
        @transactions ++ @subscriptions ++ @adjustments,
        &String.replace(&1, "-", ".", global: false)
      )

    on_disk = @dir |> File.ls!() |> Enum.filter(&String.ends_with?(&1, ".json"))

    assert Enum.sort(Enum.map(names, &String.replace(&1, "-", "_"))) == Enum.sort(listed)

    assert Enum.sort(on_disk) ==
             Enum.sort(
               Enum.map(@transactions ++ @subscriptions ++ @adjustments, &(&1 <> ".json"))
             )
  end

  describe "the reader takes Paddle's examples as they are" do
    test "every example is a signed-notification envelope of the event it is named after" do
      for name <- @transactions ++ @subscriptions ++ @adjustments do
        event = fixture(name)
        assert {:ok, parsed} = Payload.event(event), name

        assert parsed.type ==
                 String.replace(name, "-", ".", global: false) |> String.replace("-", "_")
      end
    end

    test "transactions: no address in a notification, null custom_data, quantities and line item ids kept" do
      {:ok, t} = Payload.transaction(data("transaction-completed"))
      assert t.country == nil
      assert t.custom_data == %{}
      assert t.status == "completed" and t.origin == "web"
      assert [%{quantity: 10, item_id: "txnitm_" <> _} | _] = t.items
      assert Enum.all?(t.items, &is_binary(&1.item_id))
      assert t.period_start && t.period_end
      assert is_integer(t.total) and is_integer(t.fee)
    end

    test "a failed payment is read as failed while Paddle keeps the transaction ready" do
      {:ok, t} = Payload.transaction(data("transaction-payment-failed"))
      assert t.status == "ready"
      assert t.payment_failed?
    end

    test "canceled and paused subscriptions have no period; the active ones do" do
      for name <- ~w(subscription-canceled subscription-paused) do
        {:ok, s} = Payload.subscription(data(name))
        assert s.period_start == nil and s.period_end == nil, name
      end

      {:ok, paused} = Payload.subscription(data("subscription-paused"))
      assert paused.paused_at

      for name <-
            ~w(subscription-created subscription-activated subscription-updated subscription-resumed) do
        {:ok, s} = Payload.subscription(data(name))
        assert s.period_start && s.period_end, name
        assert s.price_ids != []
      end
    end

    test "adjustments: refund, partial, and the line item they name" do
      {:ok, a} = Payload.adjustment(data("adjustment-created"))
      assert a.action == "refund" and a.type == "partial"
      assert a.amount == 100 and a.tax == 8
      assert a.status == "pending_approval"
    end
  end

  describe "fulfilment of Paddle's examples" do
    setup do
      use_provider("paddle")
      :ok
    end

    test "a transaction for nobody Stabileo knows waits, and an adjustment for it waits too" do
      assert {:ok, :queued} =
               notify("transaction.completed", data("transaction-completed"), "evt_fx_1")

      assert {:ok, :queued} = notify("adjustment.created", data("adjustment-created"), "evt_fx_2")
      assert Repo.aggregate(from(e in BillingEvent, where: e.status == "failed"), :count) == 2
      assert Repo.aggregate(BillingTransaction, :count) == 0
    end

    test "Paddle's multi-item, per-seat example is not a Stabileo purchase: no credits, an issue to look at" do
      account = Factory.insert(:account)
      customer(account, data("transaction-completed")["customer_id"])

      assert {:ok, :processed} =
               notify("transaction.completed", data("transaction-completed"), "evt_fx_3")

      assert Ledger.balance(account.id, "test") == 0
      row = Repo.one!(BillingTransaction)
      assert row.credits_granted_micros == 0
      assert row.kind == "subscription_first"
      assert row.item_id == nil
      assert [%{kind: kind}] = Repo.all(BillingIssue)
      assert kind in ["unexpected_transaction", "ambiguous_items"]
    end

    test "the canceled example clears the kept period" do
      account = Factory.insert(:account)
      canceled = data("subscription-canceled")
      customer(account, canceled["customer_id"])

      active =
        data("subscription-updated")
        |> Map.merge(%{
          "id" => canceled["id"],
          "customer_id" => canceled["customer_id"],
          "updated_at" => "2024-01-01T00:00:00Z"
        })

      {:ok, :processed} = notify("subscription.updated", active, "evt_fx_4")
      assert Repo.one!(BillingSubscription).current_period_end

      {:ok, :processed} = notify("subscription.canceled", canceled, "evt_fx_5")
      sub = Repo.one!(BillingSubscription)
      assert sub.status == "canceled"
      assert sub.current_period_start == nil and sub.current_period_end == nil
    end
  end

  describe "the simulator speaks Paddle's shapes" do
    defp keys(map) when is_map(map), do: map |> Map.keys() |> MapSet.new()

    defp sim(kind) do
      Repo.all(from(e in BillingSimulatedEntity, where: e.kind == ^kind, select: e.data))
    end

    test "every field the simulator sends exists in Paddle's example, and the nullable ones are sent as null" do
      account = Factory.insert(:account)
      {:ok, order, _} = Checkout.start(account, %{"price_id" => price("pro").id})
      {:ok, _} = Simulator.pay(account, order.id, %{"card" => "4242 4242 4242 4242"})
      [sub] = sim("subscription")
      {:ok, _} = Simulated.renew(sub["id"])
      {:ok, _} = Simulated.cancel_subscription(sub["id"], :immediately)
      [txn | _] = sim("transaction")

      {:ok, _} =
        Simulated.create_refund(%{transaction_id: txn["id"], type: :full, reason: "test"})

      sent = fn prefix ->
        for %{"event_type" => type, "data" => d} <- sim("event"),
            String.starts_with?(type, prefix),
            do: d
      end

      checks = [
        {"transaction.", "transaction-completed"},
        {"subscription.", "subscription-canceled"},
        {"adjustment.", "adjustment-updated"}
      ]

      for {kind, _example} <- checks, do: assert(sent.(kind) != [], kind)

      for {kind, example} <- checks, entity <- sent.(kind) do
        extra = entity |> keys() |> MapSet.difference(keys(data(example)))

        assert MapSet.size(extra) == 0,
               "#{kind} #{entity["id"]} sends #{inspect(MapSet.to_list(extra))}"
      end

      [canceled] = sim("subscription")
      assert canceled["status"] == "canceled"

      assert Map.has_key?(canceled, "current_billing_period") and
               canceled["current_billing_period"] == nil

      assert Map.has_key?(canceled, "next_billed_at") and canceled["next_billed_at"] == nil

      renewal = Enum.find(sim("transaction"), &(&1["origin"] == "subscription_recurring"))
      assert Map.has_key?(renewal, "custom_data") and renewal["custom_data"] == nil
      assert [%{"id" => "txnitm_" <> _}] = renewal["details"]["line_items"]

      for txn <- sent.("transaction."),
          do:
            assert(
              [%{"id" => "txnitm_" <> _, "price_id" => "pri_" <> _}] =
                txn["details"]["line_items"]
            )

      assert Repo.all(from(t in StabileoRepo.Schemas.BillingTransaction, select: t.item_id))
             |> Enum.all?(&match?("txnitm_" <> _, &1))

      assert sent.("transaction.") != []
      for txn <- sent.("transaction."), do: refute(Map.has_key?(txn, "address"))
    end
  end
end
