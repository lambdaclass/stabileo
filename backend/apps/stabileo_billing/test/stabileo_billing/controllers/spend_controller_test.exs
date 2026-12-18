defmodule StabileoBilling.Controllers.SpendControllerTest do
  use StabileoBilling.ConnCase, async: false

  alias StabileoAi.Ledger

  setup do
    account = Factory.insert(:account)

    {:ok, _} =
      Repo.transaction(fn ->
        {:ok, _, b} =
          Ledger.post(Ledger.lock(account.id, "test"), "purchase", credits(1_000), %{
            source: "test",
            lot: %{origin: "purchase"}
          })

        b
      end)

    {:ok, account: account, token: log_in(account)}
  end

  test "without a session every spend route is 401" do
    for {method, path} <- [
          get: "/spend",
          put: "/spend/limits",
          post: "/spend/estimates",
          post: "/spend/reservations",
          get: "/spend/history"
        ] do
      body = json_body(request(method, path), 401)
      assert body["error"] == "missing_token"
    end
  end

  test "the summary says balance, held, available, spent, limits and warnings", %{token: token} do
    data = json_body(request(:get, "/spend", %{}, token), 200)["data"]

    assert data["balance_micros"] == credits(1_000) and data["held_micros"] == 0 and
             data["available_micros"] == credits(1_000)

    assert data["limits"]["confirm_above_micros"] == credits(100)
    assert data["mode"] == "test"
    assert is_list(data["warnings"])
  end

  test "an estimate with its alternatives; an unknown operation is 422", %{token: token} do
    data =
      json_body(
        request(:post, "/spend/estimates", %{"operation" => "read_plan", "sheets" => 20}, token),
        200
      )["data"]

    assert data["source"] == "assumed" and data["needs_confirmation"] and not data["fits"]
    assert Enum.any?(data["alternatives"], &(&1["kind"] == "one_sheet"))

    body = json_body(request(:post, "/spend/estimates", %{"operation" => "nope"}, token), 422)
    assert body["error"] == "validation_error" and body["details"]["operation"]
  end

  test "reserving: 409 until confirmed, 201 when confirmed, the same hold again with the same key",
       %{token: token} do
    params = %{
      "operation" => "build_model",
      "credits" => 150,
      "idempotency_key" => "click-0000001"
    }

    body = json_body(request(:post, "/spend/reservations", params, token), 409)

    assert body["error"] == "confirmation_required" and
             body["details"]["credits_micros"] == credits(150)

    first =
      json_body(
        request(:post, "/spend/reservations", Map.put(params, "confirmed", true), token),
        201
      )["data"]

    again =
      json_body(
        request(:post, "/spend/reservations", Map.put(params, "confirmed", true), token),
        201
      )["data"]

    assert first["id"] == again["id"] and first["status"] == "open"
  end

  test "over what is available it is 422 with the reason and alternatives", %{token: token} do
    params = %{
      "operation" => "engineering_review",
      "credits" => 2_000,
      "idempotency_key" => "click-0000002",
      "confirmed" => true
    }

    body = json_body(request(:post, "/spend/reservations", params, token), 422)
    assert body["error"] == "spend_refused" and body["details"]["reason"] == "available"
    assert body["details"]["alternatives"] != []
  end

  test "consume and release a hold; another account's hold is 404", %{token: token} do
    hold =
      json_body(
        request(
          :post,
          "/spend/reservations",
          %{"operation" => "chat", "credits" => 20, "idempotency_key" => "click-0000003"},
          token
        ),
        201
      )["data"]

    used =
      json_body(
        request(
          :post,
          "/spend/reservations/#{hold["id"]}/consume",
          %{"credits" => 5, "step_key" => "step-0000001"},
          token
        ),
        200
      )["data"]

    assert used["consumed_micros"] == credits(5)

    body =
      json_body(
        request(
          :post,
          "/spend/reservations/#{hold["id"]}/consume",
          %{"credits" => 50, "step_key" => "step-0000002"},
          token
        ),
        422
      )

    assert body["error"] == "over_reservation"

    released =
      json_body(request(:post, "/spend/reservations/#{hold["id"]}/release", %{}, token), 200)[
        "data"
      ]

    assert released["status"] == "released"

    other = log_in(Factory.insert(:account))

    assert json_body(request(:post, "/spend/reservations/#{hold["id"]}/release", %{}, other), 404)[
             "error"
           ] == "not_found"
  end

  test "limits are set and shown; an invalid one is 422", %{token: token} do
    data =
      json_body(
        request(
          :put,
          "/spend/limits",
          %{"monthly_cap_credits" => 300, "confirm_above_credits" => 50},
          token
        ),
        200
      )["data"]

    assert data["limits"]["monthly_cap_micros"] == credits(300) and
             data["limits"]["confirm_above_micros"] == credits(50)

    body =
      json_body(request(:put, "/spend/limits", %{"monthly_cap_credits" => "a lot"}, token), 422)

    assert body["error"] == "validation_error"
  end

  test "the history lists categorized movements", %{token: token} do
    hold =
      json_body(
        request(
          :post,
          "/spend/reservations",
          %{"operation" => "chat", "credits" => 10, "idempotency_key" => "click-0000004"},
          token
        ),
        201
      )["data"]

    json_body(
      request(
        :post,
        "/spend/reservations/#{hold["id"]}/consume",
        %{"credits" => 10, "step_key" => "step-0000003"},
        token
      ),
      200
    )

    rows = json_body(request(:get, "/spend/history", %{}, token), 200)["data"]
    assert Enum.map(rows, & &1["category"]) |> Enum.sort() == ["consumed", "granted", "reserved"]
  end

  test "with billing off it is 403", %{token: token} do
    {:ok, _} = StabileoRepo.Features.set_billing_enabled(false)
    assert json_body(request(:get, "/spend", %{}, token), 403)["error"] == "billing_disabled"
  end
end
