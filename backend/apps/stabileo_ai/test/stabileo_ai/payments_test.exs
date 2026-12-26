defmodule StabileoAi.PaymentsTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoAi.{Ledger, Payments, PaymentsHttpStub}
  alias StabileoAi.Workers.PendingPayments
  alias StabileoRepo.{Factory, Features}
  alias StabileoRepo.Schemas.{AiLedgerEntry, AiPayment}

  @return "https://stabileo.test/ai-payment.html"

  setup do
    {:ok, _} = Features.set_ai_service_enabled(true)
    {:ok, _} = Features.set_ai_purchases_enabled(true)
    %{account: Factory.insert(:account)}
  end

  defp stripe(state) do
    PaymentsHttpStub.stub(fn
      %{method: :post} -> {:ok, 200, PaymentsHttpStub.session("cs_1")}
      %{method: :get} -> {:ok, 200, state.()}
    end)
  end

  defp started(account, state \\ fn -> PaymentsHttpStub.session("cs_1") end) do
    stripe(state)
    {:ok, payment, _url} = Payments.start(account, %{"amount_cents" => 1_000}, @return)
    payment
  end

  defp entries(account, kind) do
    Repo.all(from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == ^kind))
  end

  defp notify(type, object), do: apply_event(PaymentsHttpStub.event(type, object))
  defp apply_event({raw, headers}), do: Payments.notify("stripe", raw, headers)

  describe "start/3" do
    test "writes a pending payment and asks Stripe for a checkout of that amount", %{
      account: account
    } do
      stripe(fn -> PaymentsHttpStub.session("cs_1") end)

      assert {:ok, payment, url} = Payments.start(account, %{"amount_cents" => 1_000}, @return)
      assert url == "https://checkout.stripe.test/c/pay/cs_1"

      saved = Repo.get!(AiPayment, payment.id)
      assert saved.account_id == account.id
      assert saved.source == "stripe"
      assert saved.external_id == "cs_1"
      assert saved.amount_cents == 1_000
      assert saved.status == "pending"
      assert Ledger.balance(account.id) == 0

      assert [sent] = PaymentsHttpStub.requests()
      assert sent.url == "https://api.stripe.com/v1/checkout/sessions"
      assert sent.headers["authorization"] == "Bearer sk_test_secret"
      assert sent.form["mode"] == "payment"
      assert sent.form["client_reference_id"] == payment.id
      assert sent.form["customer_email"] == account.email
      assert sent.form["line_items[0][price_data][unit_amount]"] == "1000"
      assert sent.form["line_items[0][price_data][currency]"] == "usd"
      assert sent.form["payment_method_types[0]"] == "card"
      assert sent.form["success_url"] == @return <> "?payment=" <> payment.id
      assert sent.form["cancel_url"] == @return <> "?payment=" <> payment.id <> "&cancelled=1"
    end

    test "refuses an amount that is not offered", %{account: account} do
      stripe(fn -> PaymentsHttpStub.session("cs_1") end)

      for amount <- [1, 999, -500, "1000", nil] do
        assert {:error, {:validation, errors}} =
                 Payments.start(account, %{"amount_cents" => amount}, @return)

        assert errors == %{"amount_cents" => ["must be one of 500, 1000, 2000, 5000"]}
      end

      assert Repo.aggregate(AiPayment, :count) == 0
      assert PaymentsHttpStub.requests() == []
    end

    test "sells no balance beside the plans: a top-up then has one door, with billing's rule", %{
      account: account
    } do
      before = started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)
      {:ok, _} = Features.set_billing_enabled(true)

      assert Payments.start(account, %{"amount_cents" => 1_000}, @return) ==
               {:error, :ai_purchases_disabled}

      refute Payments.available?()
      assert Repo.aggregate(AiPayment, :count) == 1

      assert {:ok, %{status: "paid"}} = Payments.settle(before.id)
      assert Ledger.balance(account.id) == 10_000_000
    end

    test "refuses while purchases, or the service, are off", %{account: account} do
      stripe(fn -> PaymentsHttpStub.session("cs_1") end)

      {:ok, _} = Features.set_ai_purchases_enabled(false)

      assert Payments.start(account, %{"amount_cents" => 1_000}, @return) ==
               {:error, :ai_purchases_disabled}

      refute Payments.available?()

      {:ok, _} = Features.set_ai_purchases_enabled(true)
      {:ok, _} = Features.set_ai_service_enabled(false)

      assert Payments.start(account, %{"amount_cents" => 1_000}, @return) ==
               {:error, :ai_service_disabled}

      assert PaymentsHttpStub.requests() == []
    end

    test "refuses where no payment source is configured", %{account: account} do
      previous = Application.get_env(:stabileo_ai, :payments)
      on_exit(fn -> Application.put_env(:stabileo_ai, :payments, previous) end)

      for settings <- [
            [],
            [source: "stripe"],
            [source: "paypal", stripe_secret_key: "k", stripe_webhook_secret: "w"]
          ] do
        Application.put_env(:stabileo_ai, :payments, settings)
        refute Payments.available?()

        assert Payments.start(account, %{"amount_cents" => 1_000}, @return) ==
                 {:error, :ai_payment_source_unavailable}
      end
    end

    test "a checkout Stripe does not create leaves the payment failed", %{account: account} do
      PaymentsHttpStub.stub(fn _ -> {:ok, 402, %{"error" => %{"message" => "no"}}} end)

      assert Payments.start(account, %{"amount_cents" => 1_000}, @return) ==
               {:error, :ai_payment_source_error}

      assert [%{status: "failed", external_id: nil}] = Repo.all(AiPayment)
      assert Ledger.balance(account.id) == 0
    end
  end

  describe "settle/1" do
    test "adds the balance once the checkout is paid, a dollar for a dollar", %{account: account} do
      payment = started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)

      assert {:ok, settled} = Payments.settle(payment.id)
      assert settled.status == "paid"
      assert settled.external_payment_id == "pi_cs_1"
      assert settled.paid_at

      assert [entry] = entries(account, "purchase")
      assert entry.amount_micros == 10_000_000
      assert entry.source == "stripe"
      assert entry.external_id == "cs_1"
      assert Ledger.balance(account.id) == 10_000_000
    end

    test "run again, it adds nothing more and does not ask Stripe", %{account: account} do
      payment = started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)
      {:ok, _} = Payments.settle(payment.id)
      asked = length(PaymentsHttpStub.requests())

      assert {:ok, again} = Payments.settle(payment.id)
      assert again.status == "paid"
      assert length(entries(account, "purchase")) == 1
      assert Ledger.balance(account.id) == 10_000_000
      assert length(PaymentsHttpStub.requests()) == asked
    end

    test "an unpaid checkout stays pending and an expired one is closed", %{account: account} do
      payment = started(account)
      assert {:ok, %{status: "pending"}} = Payments.settle(payment.id)

      stripe(fn -> PaymentsHttpStub.session("cs_1", %{"status" => "expired"}) end)
      assert {:ok, %{status: "expired"}} = Payments.settle(payment.id)
      assert Ledger.balance(account.id) == 0
    end

    test "an amount or currency that differs from the payment is not applied", %{account: account} do
      for overrides <- [%{"amount_total" => 5_000}, %{"currency" => "eur"}] do
        payment = started(account, fn -> PaymentsHttpStub.paid_session("cs_1", overrides) end)
        Repo.update_all(from(p in AiPayment, where: p.id != ^payment.id), set: [external_id: nil])

        assert Payments.settle(payment.id) == {:error, :amount_mismatch}
        assert Repo.get!(AiPayment, payment.id).status == "pending"
        Repo.delete_all(from(p in AiPayment, where: p.id == ^payment.id))
      end

      assert Ledger.balance(account.id) == 0
    end

    test "asks Stripe with no transaction open, and a payment settled meanwhile is not paid twice",
         %{account: account} do
      test_pid = self()

      payment =
        started(account, fn ->
          send(test_pid, {:in_transaction, Repo.in_transaction?()})
          PaymentsHttpStub.paid_session("cs_1")
        end)

      assert {:ok, %{status: "paid"}} = Payments.settle(payment.id)
      assert_received {:in_transaction, false}

      Repo.update_all(from(p in AiPayment, where: p.id == ^payment.id), set: [status: "pending"])

      PaymentsHttpStub.stub(fn %{method: :get} ->
        Repo.update_all(from(p in AiPayment, where: p.id == ^payment.id), set: [status: "paid"])
        {:ok, 200, PaymentsHttpStub.paid_session("cs_1")}
      end)

      assert {:ok, %{status: "paid"}} = Payments.settle(payment.id)
      assert [_one] = entries(account, "purchase")
      assert Ledger.balance(account.id) == 10_000_000
    end

    test "without Stripe's secret key it answers an error instead of raising", %{account: account} do
      payment = started(account)
      previous = Application.get_env(:stabileo_ai, :payments)
      on_exit(fn -> Application.put_env(:stabileo_ai, :payments, previous) end)
      Application.put_env(:stabileo_ai, :payments, Keyword.put(previous, :stripe_secret_key, nil))

      assert Payments.settle(payment.id) == {:error, :not_configured}
      assert Repo.get!(AiPayment, payment.id).status == "pending"
    end

    test "Stripe unreachable leaves the payment as it was", %{account: account} do
      payment = started(account)
      PaymentsHttpStub.stub(fn _ -> {:error, :timeout} end)

      assert Payments.settle(payment.id) == {:error, :timeout}
      assert Repo.get!(AiPayment, payment.id).status == "pending"
    end
  end

  describe "refresh/2" do
    test "settles the account's own payment and answers it", %{account: account} do
      payment = started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)

      assert {:ok, refreshed} = Payments.refresh(account, payment.id)
      assert refreshed.status == "paid"
      assert Ledger.balance(account.id) == 10_000_000
    end

    test "another account's payment, or an id that is none, is not found", %{account: account} do
      payment = started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)
      other = Factory.insert(:account)

      assert Payments.refresh(other, payment.id) == {:error, :not_found}
      assert Payments.refresh(account, "nope") == {:error, :not_found}
      assert Repo.get!(AiPayment, payment.id).status == "pending"
      assert Ledger.balance(account.id) == 0
    end

    test "answers the payment as it stands when Stripe cannot be asked", %{account: account} do
      payment = started(account)
      PaymentsHttpStub.stub(fn _ -> {:error, :timeout} end)

      assert {:ok, %{status: "pending"}} = Payments.refresh(account, payment.id)
    end
  end

  describe "notify/3" do
    test "a paid checkout notification adds the balance, and a repeat adds nothing", %{
      account: account
    } do
      started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)

      assert notify("checkout.session.completed", %{id: "cs_1"}) == :ok
      assert notify("checkout.session.completed", %{id: "cs_1"}) == :ok
      assert notify("checkout.session.async_payment_succeeded", %{id: "cs_1"}) == :ok

      assert length(entries(account, "purchase")) == 1
      assert Ledger.balance(account.id) == 10_000_000
    end

    test "an expired checkout notification closes the payment", %{account: account} do
      payment =
        started(account, fn -> PaymentsHttpStub.session("cs_1", %{"status" => "expired"}) end)

      assert notify("checkout.session.expired", %{id: "cs_1"}) == :ok
      assert Repo.get!(AiPayment, payment.id).status == "expired"
    end

    test "a bad signature, an old timestamp or another secret is refused", %{account: account} do
      started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)
      {raw, headers} = PaymentsHttpStub.event("checkout.session.completed", %{id: "cs_1"})

      assert Payments.notify("stripe", raw <> " ", headers) == {:error, :invalid_signature}
      assert Payments.notify("stripe", raw, []) == {:error, :invalid_signature}

      assert Payments.notify("stripe", raw, [{"stripe-signature", "t=1,v1=abc"}]) ==
               {:error, :invalid_signature}

      old = System.system_time(:second) - 301

      assert apply_event(
               PaymentsHttpStub.event("checkout.session.completed", %{id: "cs_1"}, at: old)
             ) ==
               {:error, :invalid_signature}

      assert apply_event(
               PaymentsHttpStub.event("checkout.session.completed", %{id: "cs_1"},
                 secret: "whsec_other"
               )
             ) ==
               {:error, :invalid_signature}

      assert Ledger.balance(account.id) == 0
    end

    test "a signed body that is not an event is an invalid payload" do
      timestamp = System.system_time(:second)
      signature = StabileoAi.Payments.Stripe.sign("whsec_test_secret", timestamp, "not json")
      headers = [{"stripe-signature", "t=#{timestamp},v1=#{signature}"}]

      assert Payments.notify("stripe", "not json", headers) == {:error, :invalid_payload}
    end

    test "an event of another kind is accepted and changes nothing", %{account: account} do
      started(account)
      assert notify("customer.created", %{id: "cus_1"}) == :ok
      assert Ledger.balance(account.id) == 0
    end

    test "a notification for a checkout not recorded yet asks to be sent again" do
      assert notify("checkout.session.completed", %{id: "cs_unknown"}) == {:error, :not_ready}

      assert notify("refund.created", %{
               id: "re_1",
               payment_intent: "pi_unknown",
               amount: 100,
               status: "succeeded"
             }) ==
               {:error, :not_ready}
    end

    test "a full refund takes the balance back, once", %{account: account} do
      payment = started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)
      {:ok, _} = Payments.settle(payment.id)
      refund = %{id: "re_1", payment_intent: "pi_cs_1", amount: 1_000, status: "succeeded"}

      assert notify("refund.created", refund) == :ok
      assert notify("refund.created", refund) == :ok

      assert [entry] = entries(account, "refund")
      assert entry.amount_micros == -10_000_000
      assert entry.external_id == "re_1"
      assert Ledger.balance(account.id) == 0

      saved = Repo.get!(AiPayment, payment.id)
      assert saved.status == "refunded"
      assert saved.refunded_cents == 1_000
    end

    test "partial refunds add up, never past what was paid, and may leave the balance below zero",
         %{account: account} do
      payment = started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)
      {:ok, _} = Payments.settle(payment.id)

      Repo.transaction(fn ->
        {:ok, _entry, _balance} = account.id |> Ledger.lock() |> Ledger.post("usage", -9_000_000)
      end)

      assert notify("refund.created", %{
               id: "re_1",
               payment_intent: "pi_cs_1",
               amount: 400,
               status: "succeeded"
             }) ==
               :ok

      assert Repo.get!(AiPayment, payment.id).status == "paid"
      assert Ledger.balance(account.id) == -3_000_000

      assert notify("refund.created", %{
               id: "re_2",
               payment_intent: "pi_cs_1",
               amount: 900,
               status: "succeeded"
             }) ==
               :ok

      saved = Repo.get!(AiPayment, payment.id)
      assert saved.status == "refunded"
      assert saved.refunded_cents == 1_000
      assert Enum.sum(Enum.map(entries(account, "refund"), & &1.amount_micros)) == -10_000_000
      assert Ledger.balance(account.id) == -9_000_000
    end

    test "a refund counts once it has succeeded, from either of Stripe's refund events",
         %{account: account} do
      payment = started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)
      {:ok, _} = Payments.settle(payment.id)
      refund = %{id: "re_1", payment_intent: "pi_cs_1", amount: 1_000}

      for status <- ["pending", "failed", "canceled", "requires_action"] do
        assert notify("refund.created", Map.put(refund, :status, status)) == :ok
        assert notify("refund.updated", Map.put(refund, :status, status)) == :ok
      end

      assert entries(account, "refund") == []
      assert Ledger.balance(account.id) == 10_000_000

      assert notify("refund.updated", Map.put(refund, :status, "succeeded")) == :ok
      assert notify("refund.created", Map.put(refund, :status, "succeeded")) == :ok

      assert [entry] = entries(account, "refund")
      assert entry.amount_micros == -10_000_000
      assert Repo.get!(AiPayment, payment.id).status == "refunded"
    end

    test "a chargeback takes the balance back and marks the payment disputed", %{account: account} do
      payment = started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)
      {:ok, _} = Payments.settle(payment.id)

      assert notify("charge.dispute.created", %{
               id: "dp_1",
               payment_intent: "pi_cs_1",
               amount: 1_000
             }) == :ok

      assert Repo.get!(AiPayment, payment.id).status == "disputed"
      assert Ledger.balance(account.id) == 0
    end
  end

  describe "the background check" do
    defp age(payment, seconds) do
      at = DateTime.utc_now() |> DateTime.add(-seconds) |> DateTime.truncate(:second)
      Repo.update_all(from(p in AiPayment, where: p.id == ^payment.id), set: [inserted_at: at])
    end

    test "settles a payment left pending for ten minutes", %{account: account} do
      payment = started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)
      age(payment, 601)

      assert Payments.stale_pending() == [payment.id]
      assert PendingPayments.perform(%Oban.Job{}) == :ok

      assert Repo.get!(AiPayment, payment.id).status == "paid"
      assert Ledger.balance(account.id) == 10_000_000
      assert Payments.stale_pending() == []
    end

    test "leaves alone a payment just started, one settled and one older than three days", %{
      account: account
    } do
      fresh = started(account, fn -> PaymentsHttpStub.paid_session("cs_1") end)
      assert Payments.stale_pending() == []

      age(fresh, 3 * 86_400 + 1)
      assert Payments.stale_pending() == []

      age(fresh, 601)
      {:ok, _} = Payments.settle(fresh.id)
      assert Payments.stale_pending() == []
    end

    test "one payment Stripe cannot answer for does not stop the others", %{account: account} do
      first = started(account)

      Repo.update_all(from(p in AiPayment, where: p.id == ^first.id),
        set: [external_id: "cs_down"]
      )

      PaymentsHttpStub.stub(fn
        %{method: :post} ->
          {:ok, 200, PaymentsHttpStub.session("cs_2")}

        %{method: :get, url: url} ->
          if String.ends_with?(url, "cs_down"),
            do: {:error, :timeout},
            else: {:ok, 200, PaymentsHttpStub.paid_session("cs_2")}
      end)

      {:ok, second, _url} = Payments.start(account, %{"amount_cents" => 1_000}, @return)
      age(first, 900)
      age(second, 800)

      assert PendingPayments.perform(%Oban.Job{}) == :ok
      assert Repo.get!(AiPayment, first.id).status == "pending"
      assert Repo.get!(AiPayment, second.id).status == "paid"
    end
  end

  describe "an account being erased" do
    test "restricted, it starts no purchase, and one paid meanwhile is still recorded", %{
      account: account
    } do
      payment = started(account)

      account
      |> Ecto.Changeset.change(is_active: false, restricted_at: ~U[2026-12-23 12:00:00Z])
      |> Repo.update!()

      assert Payments.start(account, %{"amount_cents" => 1_000}, @return) ==
               {:error, :account_unavailable}

      stripe(fn -> PaymentsHttpStub.paid_session("cs_1") end)
      assert {:ok, %{status: "paid"}} = Payments.settle(payment.id)
      assert [%{amount_micros: 10_000_000}] = entries(account, "purchase")
      assert Repo.aggregate(AiPayment, :count) == 1
    end

    test "erased, settling finds nothing", %{account: account} do
      payment = started(account)
      Repo.delete!(account)
      assert Payments.settle(payment.id) == {:error, :not_found}
    end
  end
end
