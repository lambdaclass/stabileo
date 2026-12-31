defmodule StabileoAi.Controllers.Admin.AccountControllerTest do
  use StabileoAi.ConnCase, async: false

  import Ecto.Query

  alias StabileoAi.Ledger
  alias StabileoRepo.Schemas.{AdminAction, AiLedgerEntry, Feedback}

  setup do
    admin = Factory.insert(:admin)
    %{admin: admin, token: admin_log_in(admin), account: Factory.insert(:account)}
  end

  test "POST /accounts/:id/grants adds balance with a note and records it", %{
    admin: admin,
    token: token,
    account: account
  } do
    body =
      :post
      |> admin_request(
        "/accounts/#{account.id}/grants",
        %{"amount_micros" => 5_000_000, "note" => " staff test "},
        token
      )
      |> json_body(201)

    assert body["data"]["kind"] == "admin_grant"
    assert body["data"]["amount_micros"] == 5_000_000
    assert body["data"]["balance_after_micros"] == 5_000_000
    assert body["data"]["note"] == "staff test"
    assert body["data"]["admin_id"] == admin.id

    assert Ledger.balance(account.id) == 5_000_000
    saved = Repo.one!(from(e in AiLedgerEntry, where: e.account_id == ^account.id))
    assert saved.admin_id == admin.id

    audit = Repo.one!(from(a in AdminAction, where: a.action == "ai.grant"))
    assert audit.admin_id == admin.id
    assert audit.target_id == account.id

    assert audit.details == %{
             "amount_micros" => 5_000_000,
             "note" => "staff test",
             "origin" => "admin",
             "mode" => "live",
             "expires_at" => nil
           }
  end

  test "a negative grant removes balance", %{token: token, account: account} do
    admin_request(
      :post,
      "/accounts/#{account.id}/grants",
      %{"amount_micros" => 300, "note" => "in"},
      token
    )

    body =
      :post
      |> admin_request(
        "/accounts/#{account.id}/grants",
        %{"amount_micros" => -100, "note" => "out"},
        token
      )
      |> json_body(201)

    assert body["data"]["balance_after_micros"] == 200
    assert Ledger.balance(account.id) == 200
  end

  test "a grant needs an amount other than zero and a note", %{token: token, account: account} do
    body =
      :post
      |> admin_request(
        "/accounts/#{account.id}/grants",
        %{"amount_micros" => 0, "note" => " "},
        token
      )
      |> json_body(422)

    assert body["error"] == "validation_error"

    assert body["details"] == %{
             "amount_micros" => ["must be a whole number other than zero"],
             "note" => ["can't be blank"]
           }

    assert Ledger.balance(account.id) == 0
    assert Repo.aggregate(from(a in AdminAction, where: a.action == "ai.grant"), :count) == 0
  end

  test "a target brings the balance to it, adding or taking, and records the target", %{
    token: token,
    account: account
  } do
    set = fn target, note ->
      admin_request(
        :post,
        "/accounts/#{account.id}/grants",
        %{"target_micros" => target, "note" => note},
        token
      )
    end

    up = set.(2_500_000, "trial") |> json_body(201)
    assert up["data"]["amount_micros"] == 2_500_000
    assert up["data"]["balance_after_micros"] == 2_500_000

    down = set.(1_000_000, "lower") |> json_body(201)
    assert down["data"]["amount_micros"] == -1_500_000
    assert Ledger.balance(account.id) == 1_000_000

    zero = set.(0, "off") |> json_body(201)
    assert zero["data"]["amount_micros"] == -1_000_000
    assert Ledger.balance(account.id) == 0

    moves =
      Repo.all(from(a in AdminAction, where: a.action == "ai.grant"))
      |> Enum.map(&{&1.details["target_micros"], &1.details["amount_micros"]})
      |> Enum.sort(:desc)

    assert moves == [{2_500_000, 2_500_000}, {1_000_000, -1_500_000}, {0, -1_000_000}]
  end

  test "a target equal to the balance, negative, or without a note is refused", %{
    token: token,
    account: account
  } do
    post = fn body -> admin_request(:post, "/accounts/#{account.id}/grants", body, token) end

    assert post.(%{"target_micros" => 0, "note" => "same"})
           |> json_body(422)
           |> Map.get("details") ==
             %{"target_micros" => ["is the balance already"]}

    assert post.(%{"target_micros" => -1, "note" => " "}) |> json_body(422) |> Map.get("details") ==
             %{
               "target_micros" => ["must be a whole number, zero or more"],
               "note" => ["can't be blank"]
             }

    assert post.(%{"target_micros" => 1.5, "note" => "x"}) |> json_body(422) |> Map.get("details") ==
             %{"target_micros" => ["must be a whole number, zero or more"]}

    assert Ledger.balance(account.id) == 0
    assert Repo.aggregate(from(a in AdminAction, where: a.action == "ai.grant"), :count) == 0
  end

  test "two targets at once leave the balance at the last one, not at their sum", %{
    token: token,
    account: account
  } do
    [1_000_000, 1_000_000]
    |> Enum.map(fn target ->
      Task.async(fn ->
        admin_request(
          :post,
          "/accounts/#{account.id}/grants",
          %{"target_micros" => target, "note" => "race"},
          token
        )
      end)
    end)
    |> Enum.map(&Task.await/1)

    assert Ledger.balance(account.id) == 1_000_000

    assert Repo.aggregate(from(e in AiLedgerEntry, where: e.account_id == ^account.id), :count) ==
             1
  end

  test "GET /accounts/:id shows the open request for trial tokens", %{
    token: token,
    account: account
  } do
    show = fn ->
      :get |> admin_request("/accounts/#{account.id}", %{}, token) |> json_body(200)
    end

    assert show.()["data"]["request"] == nil

    request =
      Repo.insert!(%Feedback{
        kind: "ai_tokens",
        account_id: account.id,
        message: "Quiero probar",
        inserted_at: ~U[2026-12-04 10:00:00Z]
      })

    assert show.()["data"]["request"] == %{
             "id" => request.id,
             "message" => "Quiero probar",
             "inserted_at" => "2026-12-04T10:00:00Z"
           }

    Repo.update!(Ecto.Changeset.change(request, status: "done"))
    assert show.()["data"]["request"] == nil
  end

  test "GET /accounts/:id shows the balance and the entries with their notes", %{
    token: token,
    account: account
  } do
    admin_request(
      :post,
      "/accounts/#{account.id}/grants",
      %{"amount_micros" => 300, "note" => "in"},
      token
    )

    body = :get |> admin_request("/accounts/#{account.id}", %{}, token) |> json_body(200)

    assert body["data"]["account_id"] == account.id
    assert body["data"]["email"] == account.email
    assert body["data"]["balance_micros"] == 300

    assert [%{"kind" => "admin_grant", "note" => "in", "amount_micros" => 300}] =
             body["data"]["entries"]

    assert body["meta"]["total"] == 1
  end

  test "an unknown account is a 404", %{token: token} do
    for id <- [Ecto.UUID.generate(), "not-a-uuid"] do
      assert :get
             |> admin_request("/accounts/#{id}", %{}, token)
             |> json_body(404)
             |> Map.get("error") == "not_found"

      assert :post
             |> admin_request(
               "/accounts/#{id}/grants",
               %{"amount_micros" => 1, "note" => "x"},
               token
             )
             |> json_body(404)
             |> Map.get("error") == "not_found"
    end
  end

  test "GET /summary answers the totals", %{token: token} do
    assert :get |> admin_request("/summary", %{}, token) |> json_body(200) == %{"data" => []}
  end

  test "a product token, or none, is a 401", %{account: account} do
    token = log_in(account)

    for {method, path} <- [
          {:get, "/summary"},
          {:get, "/accounts/#{account.id}"},
          {:post, "/accounts/#{account.id}/grants"}
        ] do
      assert method |> admin_request(path) |> json_body(401) |> Map.get("error") ==
               "missing_token"

      assert method |> admin_request(path, %{}, token) |> json_body(401) |> Map.get("error") ==
               "invalid_token"
    end

    assert Ledger.balance(account.id) == 0
  end
end
