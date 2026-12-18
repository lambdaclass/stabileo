defmodule StabileoAi.Controllers.PurchaseControllerTest do
  use StabileoAi.ConnCase, async: false

  alias StabileoAi.{Ledger, PaymentsHttpStub}
  alias StabileoRepo.Features
  alias StabileoRepo.Schemas.AiPayment

  setup do
    {:ok, _} = Features.set_ai_service_enabled(true)
    {:ok, _} = Features.set_ai_purchases_enabled(true)
    account = Factory.insert(:account)

    PaymentsHttpStub.stub(fn
      %{method: :post} -> {:ok, 200, PaymentsHttpStub.session("cs_1")}
      %{method: :get} -> {:ok, 200, PaymentsHttpStub.paid_session("cs_1")}
    end)

    %{account: account, token: log_in(account)}
  end

  test "POST /purchases starts a checkout and answers where to pay", %{
    account: account,
    token: token
  } do
    body = :post |> request("/purchases", %{"amount_cents" => 1_000}, token) |> json_body(201)

    assert body["data"]["checkout_url"] == "https://checkout.stripe.test/c/pay/cs_1"
    assert body["data"]["status"] == "pending"
    assert body["data"]["amount_cents"] == 1_000
    assert body["data"]["currency"] == "usd"
    assert body["data"]["source"] == "stripe"

    assert Map.keys(body["data"]) |> Enum.sort() ==
             ~w(amount_cents checkout_url currency id inserted_at paid_at refunded_cents source status)

    saved = Repo.get!(AiPayment, body["data"]["id"])
    assert saved.account_id == account.id
    assert Ledger.balance(account.id) == 0

    assert [sent] = PaymentsHttpStub.requests()

    assert sent.form["success_url"] ==
             "http://localhost:4000/ai-payment.html?payment=" <> saved.id
  end

  test "POST /purchases refuses an amount that is not offered", %{token: token} do
    body = :post |> request("/purchases", %{"amount_cents" => 123}, token) |> json_body(422)

    assert body["error"] == "validation_error"
    assert body["details"] == %{"amount_cents" => ["must be one of 500, 1000, 2000, 5000"]}
    assert Repo.aggregate(AiPayment, :count) == 0
  end

  test "POST /purchases answers 403 with purchases off, and 503 with no payment source", %{
    token: token
  } do
    {:ok, _} = Features.set_ai_purchases_enabled(false)

    assert :post
           |> request("/purchases", %{"amount_cents" => 1_000}, token)
           |> json_body(403)
           |> Map.get("error") ==
             "ai_purchases_disabled"

    {:ok, _} = Features.set_ai_purchases_enabled(true)
    previous = Application.get_env(:stabileo_ai, :payments)
    Application.put_env(:stabileo_ai, :payments, [])
    on_exit(fn -> Application.put_env(:stabileo_ai, :payments, previous) end)

    assert :post
           |> request("/purchases", %{"amount_cents" => 1_000}, token)
           |> json_body(503)
           |> Map.get("error") ==
             "payment_source_unavailable"
  end

  test "POST /purchases answers 502 when Stripe does not create the checkout", %{token: token} do
    PaymentsHttpStub.stub(fn _ -> {:error, :timeout} end)

    body = :post |> request("/purchases", %{"amount_cents" => 1_000}, token) |> json_body(502)
    assert body["error"] == "payment_source_error"
  end

  test "POST /purchases/:id/refresh adds the balance when the checkout is paid", %{
    account: account,
    token: token
  } do
    id =
      :post
      |> request("/purchases", %{"amount_cents" => 1_000}, token)
      |> json_body(201)
      |> get_in(["data", "id"])

    body = :post |> request("/purchases/#{id}/refresh", %{}, token) |> json_body(200)

    assert body["data"]["status"] == "paid"
    assert body["data"]["paid_at"]
    refute Map.has_key?(body["data"], "checkout_url")
    assert Ledger.balance(account.id) == 10_000_000
  end

  test "POST /purchases/:id/refresh is a 404 for another account's payment", %{
    account: account,
    token: token
  } do
    id =
      :post
      |> request("/purchases", %{"amount_cents" => 1_000}, token)
      |> json_body(201)
      |> get_in(["data", "id"])

    other = log_in(Factory.insert(:account))

    assert :post
           |> request("/purchases/#{id}/refresh", %{}, other)
           |> json_body(404)
           |> Map.get("error") == "not_found"

    assert :post
           |> request("/purchases/nope/refresh", %{}, token)
           |> json_body(404)
           |> Map.get("error") == "not_found"

    assert Ledger.balance(account.id) == 0
  end

  test "GET /purchases lists the account's own payments, newest first", %{token: token} do
    request(:post, "/purchases", %{"amount_cents" => 500}, token)

    body = :get |> request("/purchases", %{}, token) |> json_body(200)
    assert body["meta"]["total"] == 1
    assert [%{"amount_cents" => 500, "status" => "pending"}] = body["data"]

    other = log_in(Factory.insert(:account))
    assert :get |> request("/purchases", %{}, other) |> json_body(200) |> Map.get("data") == []
  end

  test "every route is a 401 signed out and a 403 with the service off", %{token: token} do
    routes = [
      {:get, "/purchases"},
      {:post, "/purchases"},
      {:post, "/purchases/#{Ecto.UUID.generate()}/refresh"}
    ]

    for {method, path} <- routes do
      assert method |> request(path) |> json_body(401) |> Map.get("error") == "missing_token"
    end

    {:ok, _} = Features.set_ai_service_enabled(false)

    for {method, path} <- routes do
      assert method
             |> request(path, %{"amount_cents" => 1_000}, token)
             |> json_body(403)
             |> Map.get("error") ==
               "ai_service_disabled"
    end
  end
end
