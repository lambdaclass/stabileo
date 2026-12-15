defmodule StabileoAi.Controllers.WebhookControllerTest do
  use StabileoAi.ConnCase, async: false

  alias StabileoAi.{Ledger, Payments, PaymentsHttpStub}
  alias StabileoRepo.Features

  setup do
    {:ok, _} = Features.set_ai_service_enabled(true)
    {:ok, _} = Features.set_ai_purchases_enabled(true)
    account = Factory.insert(:account)

    PaymentsHttpStub.stub(fn
      %{method: :post} -> {:ok, 200, PaymentsHttpStub.session("cs_1")}
      %{method: :get} -> {:ok, 200, PaymentsHttpStub.paid_session("cs_1")}
    end)

    {:ok, payment, _url} =
      Payments.start(account, %{"amount_cents" => 1_000}, "https://stabileo.test/ai-payment.html")

    %{account: account, payment: payment}
  end

  defp deliver({raw, headers}) do
    conn = Plug.Test.conn(:post, "/payments/stripe/webhook", raw)

    conn =
      Enum.reduce(headers, conn, fn {name, value}, acc ->
        Plug.Conn.put_req_header(acc, name, value)
      end)

    conn
    |> Plug.Conn.put_req_header("content-type", "application/json")
    |> Plug.Conn.put_private(:raw_body, raw)
    |> StabileoAi.Router.call(StabileoAi.Router.init([]))
  end

  test "a signed paid notification answers 200 and adds the balance, with no session", %{
    account: account
  } do
    conn = deliver(PaymentsHttpStub.event("checkout.session.completed", %{id: "cs_1"}))

    assert json_body(conn, 200) == %{"received" => true}
    assert Ledger.balance(account.id) == 10_000_000
  end

  test "the same notification again answers 200 and adds nothing", %{account: account} do
    event = PaymentsHttpStub.event("checkout.session.completed", %{id: "cs_1"})

    assert deliver(event).status == 200
    assert deliver(event).status == 200
    assert Ledger.balance(account.id) == 10_000_000
  end

  test "a bad signature answers 400 and changes nothing", %{account: account} do
    {raw, _headers} = PaymentsHttpStub.event("checkout.session.completed", %{id: "cs_1"})

    body =
      {raw, [{"stripe-signature", "t=#{System.system_time(:second)},v1=00"}]}
      |> deliver()
      |> json_body(400)

    assert body == %{"error" => "invalid_signature"}
    assert Ledger.balance(account.id) == 0
  end

  test "a notification that cannot be applied yet answers 503 so it is sent again", %{
    account: account
  } do
    conn =
      deliver(
        PaymentsHttpStub.event("refund.created", %{
          id: "re_1",
          payment_intent: "pi_cs_1",
          amount: 1_000,
          status: "succeeded"
        })
      )

    assert json_body(conn, 503) == %{"error" => "not_applied"}
    assert Ledger.balance(account.id) == 0

    PaymentsHttpStub.stub(fn _ -> {:error, :timeout} end)

    assert deliver(PaymentsHttpStub.event("checkout.session.completed", %{id: "cs_1"})).status ==
             503
  end

  test "an event of another kind answers 200" do
    assert deliver(PaymentsHttpStub.event("customer.created", %{id: "cus_1"})).status == 200
  end

  test "a paid amount that differs from the payment answers 200, so Stripe does not resend it for days",
       %{account: account, payment: payment} do
    PaymentsHttpStub.stub(fn _ ->
      {:ok, 200, PaymentsHttpStub.paid_session("cs_1", %{"amount_total" => 5_000})}
    end)

    conn = deliver(PaymentsHttpStub.event("checkout.session.completed", %{id: "cs_1"}))

    assert json_body(conn, 200) == %{"received" => true}
    assert Repo.get!(StabileoRepo.Schemas.AiPayment, payment.id).status == "pending"
    assert Ledger.balance(account.id) == 0
  end
end
