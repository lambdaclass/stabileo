defmodule StabileoAi.Controllers.Admin.ReportsControllerTest do
  use StabileoAi.ConnCase, async: false

  import Ecto.Query

  alias StabileoAi.{Models, RequestBody}
  alias StabileoRepo.Schemas.{AdminAction, AiBalance, AiPayment, AiRequest}

  @now ~U[2026-12-04 12:00:00Z]

  setup do
    admin = Factory.insert(:admin)
    %{admin: admin, token: admin_log_in(admin)}
  end

  defp user(email, name, balance_micros) do
    account = Factory.insert(:account, %{email: email, name: name})
    Repo.insert!(%AiBalance{account_id: account.id, balance_micros: balance_micros})
    account
  end

  defp used(account, attrs) do
    Repo.insert!(
      struct!(
        %AiRequest{
          account_id: account.id,
          provider: "anthropic",
          model: "claude-opus-5-5",
          status: "completed"
        },
        attrs
      )
    )
  end

  defp payment(account, attrs) do
    Repo.insert!(
      struct!(%AiPayment{account_id: account.id, source: "stripe", amount_cents: 1_000}, attrs)
    )
  end

  describe "GET /accounts" do
    setup do
      ada = user("ai-reports-ada@example.com", "Ada Reports", 9_500_000)
      bo = user("ai-reports-bo@example.com", "Bo Reports", 0)
      Factory.insert(:account, %{email: "ai-reports-none@example.com"})

      used(ada, %{charged_micros: 300_000, inserted_at: DateTime.add(@now, -3_600)})
      used(ada, %{charged_micros: 200_000, inserted_at: @now})
      payment(ada, %{status: "paid", paid_at: @now})
      payment(ada, %{status: "refunded", paid_at: @now, refunded_cents: 400})
      payment(ada, %{status: "pending"})

      %{ada: ada, bo: bo}
    end

    test "lists the accounts with a balance, their use and what they paid", %{
      token: token,
      ada: ada,
      bo: bo
    } do
      body = :get |> admin_request("/accounts", %{}, token) |> json_body(200)

      assert body["meta"] == %{"total" => 2, "limit" => 50, "offset" => 0}

      assert body["data"] == [
               %{
                 "id" => ada.id,
                 "email" => "ai-reports-ada@example.com",
                 "name" => "Ada Reports",
                 "balance_micros" => 9_500_000,
                 "requests" => 2,
                 "charged_micros" => 500_000,
                 "paid_cents" => 1_600,
                 "last_request_at" => "2026-12-04T12:00:00Z"
               },
               %{
                 "id" => bo.id,
                 "email" => "ai-reports-bo@example.com",
                 "name" => "Bo Reports",
                 "balance_micros" => 0,
                 "requests" => 0,
                 "charged_micros" => 0,
                 "paid_cents" => 0,
                 "last_request_at" => nil
               }
             ]
    end

    test "searches, keeps those that paid, sorts and pages", %{token: token, ada: ada, bo: bo} do
      ids = fn params ->
        :get
        |> admin_request("/accounts", params, token)
        |> json_body(200)
        |> Map.fetch!("data")
        |> Enum.map(& &1["id"])
      end

      assert ids.(%{"search" => "bo rep"}) == [bo.id]
      assert ids.(%{"search" => "%"}) == []
      assert ids.(%{"paid" => "true"}) == [ada.id]
      assert ids.(%{"sort_by" => "balance_micros", "sort_dir" => "asc"}) == [bo.id, ada.id]
      assert ids.(%{"sort_by" => "email", "sort_dir" => "desc"}) == [bo.id, ada.id]

      paged =
        :get
        |> admin_request("/accounts", %{"limit" => 1, "offset" => 1}, token)
        |> json_body(200)

      assert Enum.map(paged["data"], & &1["id"]) == [bo.id]
      assert paged["meta"] == %{"total" => 2, "limit" => 1, "offset" => 1}
    end
  end

  describe "GET /payments" do
    setup do
      ada = user("ai-reports-ada@example.com", "Ada Reports", 0)
      bo = user("ai-reports-bo@example.com", "Bo Reports", 0)

      paid =
        payment(ada, %{status: "paid", paid_at: @now, inserted_at: DateTime.add(@now, -60)})

      pending = payment(bo, %{status: "pending", amount_cents: 500, inserted_at: @now})
      %{ada: ada, paid: paid, pending: pending}
    end

    test "lists every payment with its account, newest first", %{
      token: token,
      ada: ada,
      paid: paid,
      pending: pending
    } do
      body = :get |> admin_request("/payments", %{}, token) |> json_body(200)

      assert body["meta"]["total"] == 2
      assert Enum.map(body["data"], & &1["id"]) == [pending.id, paid.id]

      assert List.last(body["data"]) == %{
               "id" => paid.id,
               "account_id" => ada.id,
               "email" => "ai-reports-ada@example.com",
               "source" => "stripe",
               "amount_cents" => 1_000,
               "currency" => "usd",
               "status" => "paid",
               "refunded_cents" => 0,
               "paid_at" => "2026-12-04T12:00:00Z",
               "inserted_at" => "2026-12-04T11:59:00Z"
             }
    end

    test "filters by status and by account", %{token: token, paid: paid, pending: pending} do
      ids = fn params ->
        :get
        |> admin_request("/payments", params, token)
        |> json_body(200)
        |> Map.fetch!("data")
        |> Enum.map(& &1["id"])
      end

      assert ids.(%{"status" => "paid"}) == [paid.id]
      assert ids.(%{"status" => "no-such-status"}) == []
      assert ids.(%{"search" => "ai-reports-bo"}) == [pending.id]
      assert ids.(%{"sort_by" => "amount_cents", "sort_dir" => "asc"}) == [pending.id, paid.id]
    end
  end

  describe "the model a provider runs on" do
    test "GET /models lists each provider's models with their prices and the one in use", %{
      token: token
    } do
      body = :get |> admin_request("/models", %{}, token) |> json_body(200)

      assert Enum.map(body["data"], & &1["id"]) == ["anthropic", "gemini", "openai"]

      assert hd(body["data"]) == %{
               "id" => "anthropic",
               "available" => true,
               "model" => "claude-opus-5-5",
               "models" => [
                 %{
                   "id" => "claude-opus-5-5",
                   "input" => 4_000_000,
                   "cached_input" => 200_000,
                   "cache_write" => 5_000_000,
                   "output" => 20_000_000
                 },
                 %{
                   "id" => "claude-sonnet-5-5",
                   "input" => 2_000_000,
                   "cached_input" => 100_000,
                   "cache_write" => 2_500_000,
                   "output" => 10_000_000
                 }
               ]
             }
    end

    test "PUT /models/:provider changes it, records it, and requests go out on it", %{
      admin: admin,
      token: token
    } do
      body =
        :put
        |> admin_request("/models/anthropic", %{"model" => "claude-sonnet-5-5"}, token)
        |> json_body(200)

      assert hd(body["data"])["model"] == "claude-sonnet-5-5"
      assert Models.active("anthropic") == "claude-sonnet-5-5"
      assert Models.active("openai") == "gpt-6-astra"

      audit = Repo.one!(from(a in AdminAction, where: a.action == "ai.model"))
      assert audit.admin_id == admin.id
      assert audit.details == %{"provider" => "anthropic", "model" => "claude-sonnet-5-5"}

      assert {:ok, prepared} =
               RequestBody.prepare("anthropic", %{
                 "model" => "claude-opus-5-5",
                 "max_tokens" => 1_000,
                 "messages" => [%{"role" => "user", "content" => "A beam"}]
               })

      assert prepared.model == "claude-sonnet-5-5"
      assert Jason.decode!(prepared.body)["model"] == "claude-sonnet-5-5"

      account = Factory.insert(:account, %{email: "ai-reports-user@example.com"})
      StabileoRepo.Features.set_ai_service_enabled(true)
      shown = :get |> request("/account", %{}, log_in(account)) |> json_body(200)

      assert hd(shown["data"]["providers"]) == %{
               "id" => "anthropic",
               "models" => ["claude-sonnet-5-5"]
             }
    end

    test "a model off the provider's list is refused and nothing changes", %{token: token} do
      for model <- ["gpt-6-astra", "", nil] do
        body =
          :put |> admin_request("/models/anthropic", %{"model" => model}, token) |> json_body(422)

        assert body["error"] == "validation_error"
        assert body["details"] == %{"model" => ["is not offered"]}
      end

      assert Models.active("anthropic") == "claude-opus-5-5"
      assert Repo.aggregate(from(a in AdminAction, where: a.action == "ai.model"), :count) == 0
    end

    test "an unknown provider is a 404", %{token: token} do
      assert :put
             |> admin_request("/models/mistral", %{"model" => "x"}, token)
             |> json_body(404)
             |> Map.get("error") == "not_found"
    end
  end

  test "GET /summary counts the requests that failed", %{token: token} do
    account = user("ai-reports-ada@example.com", "Ada Reports", 0)

    used(account, %{
      charged_micros: 100,
      provider_cost_micros: 80,
      input_tokens: 10,
      output_tokens: 5
    })

    used(account, %{status: "failed"})

    assert [row] =
             :get |> admin_request("/summary", %{}, token) |> json_body(200) |> Map.fetch!("data")

    assert row["provider"] == "anthropic"
    assert row["model"] == "claude-opus-5-5"
    assert row["requests"] == 2
    assert row["failed"] == 1
    assert row["charged_micros"] == 100
    assert row["provider_cost_micros"] == 80
    assert row["input_tokens"] == 10
    assert row["output_tokens"] == 5
  end

  test "a product token, or none, is a 401 on every route" do
    token = log_in(Factory.insert(:account, %{email: "ai-reports-user@example.com"}))

    for {method, path} <- [
          {:get, "/accounts"},
          {:get, "/payments"},
          {:get, "/models"},
          {:put, "/models/anthropic"}
        ] do
      assert method |> admin_request(path) |> json_body(401) |> Map.get("error") ==
               "missing_token"

      assert method |> admin_request(path, %{}, token) |> json_body(401) |> Map.get("error") ==
               "invalid_token"
    end
  end
end
