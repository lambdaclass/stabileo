defmodule StabileoAi.Controllers.AccountControllerTest do
  use StabileoAi.ConnCase, async: false

  alias StabileoAi.Ledger
  alias StabileoRepo.Features

  setup do
    {:ok, _} = Features.set_ai_service_enabled(true)
    account = Factory.insert(:account)

    Repo.transaction(fn ->
      balance = Ledger.lock(account.id)
      {:ok, _entry, balance} = Ledger.post(balance, "admin_grant", 900, %{note: "trial"})
      {:ok, _entry, _balance} = Ledger.post(balance, "usage", -150)
    end)

    %{account: account, token: log_in(account)}
  end

  test "GET /account shows the balance, the providers and the limit", %{token: token} do
    body = :get |> request("/account", %{}, token) |> json_body(200)

    assert body["data"] == %{
             "balance_micros" => 750,
             "providers" => [
               %{"id" => "anthropic", "models" => ["claude-opus-5-5"]},
               %{"id" => "gemini", "models" => ["gemini-4-neon"]},
               %{"id" => "openai", "models" => ["gpt-6-astra"]}
             ],
             "max_output_tokens" => 64_000,
             "purchases" => %{"enabled" => false, "amounts_cents" => [500, 1_000, 2_000, 5_000]}
           }
  end

  test "GET /account leaves out a provider with no key", %{token: token} do
    previous = Application.get_env(:stabileo_ai, :openai)
    Application.put_env(:stabileo_ai, :openai, api_key: nil)
    on_exit(fn -> Application.put_env(:stabileo_ai, :openai, previous) end)

    body = :get |> request("/account", %{}, token) |> json_body(200)

    assert Enum.map(body["data"]["providers"], & &1["id"]) == ["anthropic", "gemini"]
  end

  test "GET /usage lists the account's own entries, newest first, without notes", %{token: token} do
    body = :get |> request("/usage", %{}, token) |> json_body(200)

    assert body["meta"] == %{"total" => 2, "limit" => 50, "offset" => 0}
    assert [usage, grant] = body["data"]
    assert usage["kind"] == "usage"
    assert usage["amount_micros"] == -150
    assert usage["balance_after_micros"] == 750
    assert grant["kind"] == "admin_grant"

    assert Map.keys(grant) |> Enum.sort() ==
             ~w(ai_request_id amount_micros balance_after_micros id inserted_at kind)
  end

  test "another account sees none of it" do
    other = Factory.insert(:account)

    assert :get
           |> request("/account", %{}, log_in(other))
           |> json_body(200)
           |> get_in(["data", "balance_micros"]) == 0

    assert :get |> request("/usage", %{}, log_in(other)) |> json_body(200) |> Map.get("data") ==
             []
  end

  test "both answer 403 while the service is off, and 401 signed out", %{token: token} do
    assert :get |> request("/account") |> json_body(401) |> Map.get("error") == "missing_token"
    assert :get |> request("/usage") |> json_body(401) |> Map.get("error") == "missing_token"

    {:ok, _} = Features.set_ai_service_enabled(false)

    assert :get |> request("/account", %{}, token) |> json_body(403) |> Map.get("error") ==
             "ai_service_disabled"

    assert :get |> request("/usage", %{}, token) |> json_body(403) |> Map.get("error") ==
             "ai_service_disabled"
  end
end
