defmodule StabileoAi.RequestsTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoAi.{Ledger, Requests}
  alias StabileoRepo.{Factory, Features}
  alias StabileoRepo.Schemas.{AiBalance, AiLedgerEntry, AiRequest}

  @params %{
    "model" => "anthropic/claude-opus-5.5",
    "max_completion_tokens" => 1_000,
    "messages" => [%{"role" => "user", "content" => "hello"}]
  }
  @usage {:ok,
          %{
            cost_micros: 14_000,
            input_tokens: 1_000,
            cached_input_tokens: 0,
            cache_write_tokens: 0,
            output_tokens: 500,
            provider_request_id: "gen-1"
          }}

  setup do
    {:ok, _} = Features.set_ai_service_enabled(true)
    %{account: Factory.insert(:account)}
  end

  defp fund(account, micros) do
    Repo.transaction(fn ->
      {:ok, _entry, balance} = account.id |> Ledger.lock() |> Ledger.post("admin_grant", micros)
      balance
    end)
  end

  defp entries(account, kind) do
    Repo.all(from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == ^kind))
  end

  describe "start/2" do
    test "accepts a funded account and records the request", %{account: account} do
      fund(account, 1_000_000)

      assert {:ok, started} = Requests.start(account, @params)
      assert started.api_key == "test-openrouter-key"
      assert started.stream? == false
      assert Jason.decode!(started.body) == @params

      saved = Repo.get!(AiRequest, started.request.id)
      assert saved.account_id == account.id
      assert saved.provider == "openrouter"
      assert saved.model == "anthropic/claude-opus-5.5"
      assert saved.status == "started"
      assert Ledger.balance(account.id) == 1_000_000
    end

    test "refuses while the service is off", %{account: account} do
      fund(account, 1_000_000)
      {:ok, _} = Features.set_ai_service_enabled(false)

      assert Requests.start(account, @params) == {:error, :ai_service_disabled}
      assert Repo.aggregate(AiRequest, :count) == 0
    end

    test "refuses when the deployment has no OpenRouter key", %{account: account} do
      fund(account, 1_000_000)
      previous = Application.get_env(:stabileo_ai, :openrouter)
      Application.put_env(:stabileo_ai, :openrouter, api_key: " ")
      on_exit(fn -> Application.put_env(:stabileo_ai, :openrouter, previous) end)

      assert Requests.start(account, @params) == {:error, :ai_provider_unavailable}
    end

    test "refuses an empty or negative balance", %{account: account} do
      assert Requests.start(account, @params) == {:error, :ai_insufficient_balance}

      fund(account, -5)
      assert Requests.start(account, @params) == {:error, :ai_insufficient_balance}
      assert Repo.aggregate(AiRequest, :count) == 0
    end

    test "refuses a second request while one is in flight", %{account: account} do
      fund(account, 1_000_000)
      assert {:ok, first} = Requests.start(account, @params)

      assert Requests.start(account, @params) == {:error, :ai_request_in_flight}

      assert {:ok, _} = Requests.finish(first.request, "completed", :none, 10)
      assert {:ok, second} = Requests.start(account, @params)
      assert second.request.id != first.request.id
    end

    test "a request left started past the upstream timeout is closed and no longer blocks", %{
      account: account
    } do
      fund(account, 1_000_000)
      assert {:ok, first} = Requests.start(account, @params)

      age = fn minutes ->
        DateTime.utc_now() |> DateTime.add(-minutes * 60) |> DateTime.truncate(:second)
      end

      at = fn minutes ->
        Repo.update_all(from(r in AiRequest, where: r.id == ^first.request.id),
          set: [inserted_at: age.(minutes)]
        )
      end

      at.(16)
      assert Requests.start(account, @params) == {:error, :ai_request_in_flight}
      assert Repo.get!(AiRequest, first.request.id).status == "started"

      at.(21)
      assert {:ok, _second} = Requests.start(account, @params)

      closed = Repo.get!(AiRequest, first.request.id)
      assert closed.status == "failed"
      assert closed.charged_micros == 0
    end

    test "an invalid body is refused before anything is written", %{account: account} do
      fund(account, 1_000_000)

      assert {:error, {:validation, errors}} =
               Requests.start(account, %{@params | "model" => "other"})

      assert errors == %{"model" => ["is not offered"]}
      assert Repo.aggregate(AiRequest, :count) == 0
    end

    test "the first use grants the starting balance once", %{account: account} do
      {:ok, _} = Features.set_ai_signup_grant_micros(250_000)

      assert {:ok, first} = Requests.start(account, @params)
      assert [grant] = entries(account, "signup_grant")
      assert grant.amount_micros == 250_000
      assert grant.balance_after_micros == 250_000
      assert Ledger.balance(account.id) == 250_000

      assert {:ok, _} = Requests.finish(first.request, "completed", :none, 10)
      assert {:ok, _second} = Requests.start(account, @params)
      assert length(entries(account, "signup_grant")) == 1
      assert Ledger.balance(account.id) == 250_000
    end

    test "no starting balance when the setting is zero", %{account: account} do
      assert Requests.start(account, @params) == {:error, :ai_insufficient_balance}
      assert entries(account, "signup_grant") == []
    end
  end

  describe "while plans are on sale" do
    setup do
      {:ok, _} = Features.set_billing_enabled(true)
      :ok
    end

    defp asked(tokens, content \\ "hello"),
      do: %{
        @params
        | "max_completion_tokens" => tokens,
          "messages" => [%{"role" => "user", "content" => content}]
      }

    defp sent_limit(started), do: Jason.decode!(started.body)["max_completion_tokens"]

    test "the answer is cut to what the balance pays, so the worst case never leaves a debt", %{
      account: account
    } do
      fund(account, 300_000)
      assert {:ok, started} = Requests.start(account, asked(64_000))
      limit = sent_limit(started)
      assert limit in 9_000..10_000

      bound = Repo.get!(AiRequest, started.request.id).bound_micros
      assert bound <= 300_000

      worst =
        {:ok,
         %{
           cost_micros: 5 * 20 + 20 * limit,
           input_tokens: 20,
           cached_input_tokens: 0,
           cache_write_tokens: 0,
           output_tokens: limit,
           provider_request_id: "gen-worst"
         }}

      {:ok, request} = Requests.finish(started.request, "completed", worst, 5)
      assert request.charged_micros <= bound
      assert Ledger.balance(account.id) >= 0
    end

    test "a balance that cannot pay a useful answer is refused before OpenRouter is called", %{
      account: account
    } do
      fund(account, 10_000)

      assert Requests.start(account, asked(64_000)) == {:error, :ai_insufficient_balance}
      assert Repo.aggregate(AiRequest, :count) == 0
    end

    test "a request that asks for less than the balance pays goes out as it came", %{
      account: account
    } do
      fund(account, 1_000_000)
      assert {:ok, started} = Requests.start(account, asked(1_000))
      assert sent_limit(started) == 1_000
    end

    test "what a long prompt costs counts too", %{account: account} do
      fund(account, 1_000_000)

      assert Requests.start(account, asked(1_000, String.duplicate("a", 900_000))) ==
               {:error, :ai_insufficient_balance}
    end

    test "a cut request whose cost is still being asked keeps its credits aside", %{
      account: account
    } do
      fund(account, 300_000)
      {:ok, first} = Requests.start(account, asked(9_000))
      {:ok, cut} = Requests.finish_cut(first.request, "failed", "gen-cut", 5)
      assert cut.cost_status == "pending"

      assert Requests.start(account, asked(9_000)) == {:error, :ai_insufficient_balance}

      {:ok, _} = Requests.cost_missing(cut.id)
      assert {:ok, _} = Requests.start(account, asked(9_000))
    end

    test "staff's caps on live spending bind the request and the month", %{account: account} do
      fund(account, 10_000_000)

      {:ok, _} = Features.set_ai_credit_policy(%{"per_operation_cap_credits" => 30}, "live")
      assert {:ok, first} = Requests.start(account, asked(64_000))
      assert first.request.bound_micros <= 300_000

      {:ok, _} = Requests.finish(first.request, "completed", @usage, 5)
      {:ok, _} = Features.set_ai_credit_policy(%{"monthly_cap_credits" => 3}, "live")
      assert Requests.start(account, asked(64_000)) == {:error, :ai_spend_cap}
    end
  end

  describe "finish/4" do
    test "charges the cost OpenRouter reported plus the markup, once", %{account: account} do
      {:ok, _} = Features.set_ai_markup_percent(25)
      fund(account, 1_000_000)
      {:ok, started} = Requests.start(account, @params)

      assert {:ok, request} = Requests.finish(started.request, "completed", @usage, 1_234)

      assert request.status == "completed"
      assert request.input_tokens == 1_000
      assert request.output_tokens == 500
      assert request.provider_cost_micros == 14_000
      assert request.charged_micros == 17_500
      assert request.provider_request_id == "gen-1"
      assert request.duration_ms == 1_234
      assert request.finished_at

      assert [entry] = entries(account, "usage")
      assert entry.amount_micros == -17_500
      assert entry.balance_after_micros == 1_000_000 - 17_500
      assert entry.ai_request_id == request.id
      assert Ledger.balance(account.id) == 1_000_000 - 17_500
    end

    test "a request with no usage costs nothing and writes no entry", %{account: account} do
      fund(account, 1_000_000)
      {:ok, started} = Requests.start(account, @params)

      assert {:ok, request} = Requests.finish(started.request, "failed", :none, 5)
      assert request.status == "failed"
      assert request.charged_micros == 0
      assert entries(account, "usage") == []
      assert Ledger.balance(account.id) == 1_000_000
    end

    test "the charge may take the balance below zero, and the account is then refused", %{
      account: account
    } do
      fund(account, 100)
      {:ok, started} = Requests.start(account, @params)

      assert {:ok, request} = Requests.finish(started.request, "completed", @usage, 5)
      assert Ledger.balance(account.id) == 100 - request.charged_micros
      assert Ledger.balance(account.id) < 0
      assert Requests.start(account, @params) == {:error, :ai_insufficient_balance}
    end

    test "a second usage entry for the same request is refused by the index", %{account: account} do
      fund(account, 1_000_000)
      {:ok, started} = Requests.start(account, @params)
      {:ok, request} = Requests.finish(started.request, "completed", @usage, 5)

      assert {:error, changeset} =
               Repo.transaction(fn ->
                 case account.id
                      |> Ledger.lock()
                      |> Ledger.post("usage", -1, %{ai_request_id: request.id}) do
                   {:error, changeset} -> Repo.rollback(changeset)
                   other -> other
                 end
               end)

      assert %{ai_request_id: ["has already been taken"]} = errors_on(changeset)
      assert length(entries(account, "usage")) == 1
    end
  end

  describe "ledger" do
    test "the balance is the sum of the entries", %{account: account} do
      fund(account, 500)
      fund(account, -200)
      fund(account, 50)

      assert Ledger.balance(account.id) == 350

      assert account |> entries("admin_grant") |> Enum.map(& &1.amount_micros) |> Enum.sum() ==
               350

      assert Repo.aggregate(from(b in AiBalance, where: b.account_id == ^account.id), :count) == 1
    end

    test "an account that never used the service has a balance of zero", %{account: account} do
      assert Ledger.balance(account.id) == 0
    end

    test "a second signup grant for the account is refused by the index", %{account: account} do
      post = fn ->
        Repo.transaction(fn ->
          case account.id |> Ledger.lock() |> Ledger.post("signup_grant", 10) do
            {:error, changeset} -> Repo.rollback(changeset)
            other -> other
          end
        end)
      end

      assert {:ok, _} = post.()
      assert {:error, changeset} = post.()
      assert %{account_id: ["has already been taken"]} = errors_on(changeset)
    end

    test "the summary adds up requests per day, provider and model", %{account: account} do
      fund(account, 1_000_000)
      {:ok, started} = Requests.start(account, @params)
      {:ok, request} = Requests.finish(started.request, "completed", @usage, 5)

      assert [row] = Requests.summary()
      assert row.provider == "openrouter"
      assert row.model == "anthropic/claude-opus-5.5"
      assert row.requests == 1
      assert row.input_tokens == 1_000
      assert row.output_tokens == 500
      assert row.provider_cost_micros == request.provider_cost_micros
      assert row.charged_micros == request.charged_micros
    end
  end

  describe "an account being erased" do
    setup %{account: account} do
      fund(account, 1_000_000)
      {:ok, started} = Requests.start(account, @params)
      %{request: started.request}
    end

    defp restrict(account) do
      account
      |> Ecto.Changeset.change(is_active: false, restricted_at: ~U[2026-12-23 12:00:00Z])
      |> Repo.update!()
    end

    test "restricted, it starts no request and gets no balance", %{account: account} do
      {:ok, _} = Features.set_ai_signup_grant_micros(500)
      Repo.delete_all(AiRequest)
      restrict(account)
      admin = Factory.insert(:admin)

      assert Requests.start(account, @params) == {:error, :account_unavailable}
      assert Ledger.opening_balance(account.id) == 1_000_000

      assert Ledger.admin_grant(admin, account.id, %{"amount_micros" => 5, "note" => "trial"}) ==
               {:error, :account_unavailable}

      assert Repo.aggregate(AiRequest, :count) == 0
      assert [%{kind: "admin_grant", amount_micros: 1_000_000}] = Repo.all(AiLedgerEntry)
    end

    test "restricted, the answer already running is still charged", %{
      account: account,
      request: request
    } do
      restrict(account)
      assert {:ok, %{status: "completed"}} = Requests.finish(request, "completed", @usage, 10)
      assert Ledger.balance(account.id) == 1_000_000 - 21_000
    end

    test "erased, what was running writes nothing and brings no row back", %{
      account: account,
      request: request
    } do
      Repo.delete!(account)

      assert Requests.finish(request, "completed", @usage, 10) == {:error, :request_erased}
      assert Requests.finish_cut(request, "failed", "gen-1", 10) == {:error, :request_erased}
      assert Requests.charge_generation(request.id, %{}) == {:error, :request_erased}
      assert Requests.cost_missing(request.id) == {:ok, nil}

      for schema <- [AiBalance, AiLedgerEntry, AiRequest],
          do: assert(Repo.aggregate(schema, :count) == 0)
    end
  end
end
