defmodule StabileoAi.Controllers.AccountControllerTest do
  use StabileoAi.ConnCase, async: false

  import Ecto.Query

  alias StabileoAi.Ledger
  alias StabileoRepo.Features
  alias StabileoRepo.Schemas.Feedback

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

  test "GET /account shows the balance, the model and the limit", %{token: token} do
    body = :get |> request("/account", %{}, token) |> json_body(200)

    assert body["data"] == %{
             "balance_micros" => 750,
             "available" => true,
             "model" => "anthropic/claude-opus-5.5",
             "max_output_tokens" => 64_000,
             "purchases" => %{"enabled" => false, "amounts_cents" => [500, 1_000, 2_000, 5_000]},
             "balance_request" => nil
           }
  end

  test "GET /account shows the balance request until an admin closes it", %{
    account: account,
    token: token
  } do
    open = Repo.insert!(%Feedback{account_id: account.id, kind: "ai_tokens", message: "m"})
    Repo.insert!(%Feedback{account_id: account.id, kind: "bug", message: "b"})

    other = Factory.insert(:account)
    Repo.insert!(%Feedback{account_id: other.id, kind: "ai_tokens", message: "o"})

    shown = :get |> request("/account", %{}, token) |> json_body(200)
    assert shown["data"]["balance_request"]["id"] == open.id
    assert shown["data"]["balance_request"]["status"] == "new"
    assert is_binary(shown["data"]["balance_request"]["inserted_at"])

    open |> Ecto.Changeset.change(status: "done") |> Repo.update!()

    assert :get
           |> request("/account", %{}, token)
           |> json_body(200)
           |> get_in(["data", "balance_request"]) == nil
  end

  test "GET /account gives a new account the starting balance, once", %{
    account: account,
    token: token
  } do
    {:ok, _} = Features.set_ai_signup_grant_micros(250_000)
    on_exit(fn -> StabileoRepo.SystemSettings.delete("ai_signup_grant_micros") end)
    fresh = Factory.insert(:account)
    fresh_token = log_in(fresh)

    for _ <- 1..2 do
      body = :get |> request("/account", %{}, fresh_token) |> json_body(200)
      assert body["data"]["balance_micros"] == 250_000
    end

    assert [%{kind: "signup_grant", amount_micros: 250_000, balance_after_micros: 250_000}] =
             Repo.all(
               from(e in StabileoRepo.Schemas.AiLedgerEntry, where: e.account_id == ^fresh.id)
             )

    body = :get |> request("/account", %{}, token) |> json_body(200)
    assert body["data"]["balance_micros"] == 250_750
    assert Ledger.balance(account.id) == 250_750
  end

  test "GET /account writes nothing while there is no starting balance", %{token: token} do
    fresh = Factory.insert(:account)

    body = :get |> request("/account", %{}, log_in(fresh)) |> json_body(200)

    assert body["data"]["balance_micros"] == 0

    assert Repo.all(
             from(e in StabileoRepo.Schemas.AiLedgerEntry, where: e.account_id == ^fresh.id)
           ) == []

    assert (:get |> request("/account", %{}, token) |> json_body(200))["data"]["balance_micros"] ==
             750
  end

  test "GET /account says the service is unavailable without an OpenRouter key", %{token: token} do
    previous = Application.get_env(:stabileo_ai, :openrouter)
    Application.put_env(:stabileo_ai, :openrouter, api_key: nil)
    on_exit(fn -> Application.put_env(:stabileo_ai, :openrouter, previous) end)

    body = :get |> request("/account", %{}, token) |> json_body(200)

    assert body["data"]["available"] == false
  end

  test "GET /account shows the model staff chose", %{token: token} do
    {:ok, _} = StabileoRepo.Features.set_ai_model("anthropic/claude-sonnet-5.5")

    body = :get |> request("/account", %{}, token) |> json_body(200)

    assert body["data"]["model"] == "anthropic/claude-sonnet-5.5"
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
