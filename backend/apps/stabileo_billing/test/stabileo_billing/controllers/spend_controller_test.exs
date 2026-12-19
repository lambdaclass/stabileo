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
          get: "/spend/reservations?idempotency_key=click-0000000",
          get: "/spend/reservations/x",
          post: "/spend/reservations/x/close",
          post: "/spend/reservations/x/simulate",
          post: "/sandbox/ai/chat/completions",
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

  defp estimate(token, params),
    do: json_body(request(:post, "/spend/estimates", params, token), 200)["data"]

  defp reserve(token, quote, key, status, extra \\ %{}) do
    params = Map.merge(%{"quote_id" => quote["quote_id"], "idempotency_key" => key}, extra)
    json_body(request(:post, "/spend/reservations", params, token), status)
  end

  test "an estimate is a quote: its id, the server's price in whole credits, the model and its expiry",
       %{token: token} do
    q = estimate(token, %{"operation" => "chat"})
    assert q["micros"] == credits(10) and q["p95_micros"] == 98_000
    assert q["model"] == "anthropic/claude-sonnet-5.5" and q["tier"] == "intermedio"
    assert {:ok, _} = Ecto.UUID.cast(q["quote_id"])
    assert is_binary(q["quote_expires_at"])
  end

  test "reserving: 409 naming the quote until that quote is confirmed, 201 then, the same hold with the same key",
       %{token: token} do
    q = estimate(token, %{"operation" => "build_model"})
    body = reserve(token, q, "click-0000001", 409)

    assert body["error"] == "confirmation_required" and
             body["details"]["quote_id"] == q["quote_id"] and
             body["details"]["credits_micros"] == credits(239)

    assert reserve(token, q, "click-0000001", 409, %{"confirm" => true})["error"] ==
             "confirmation_required"

    first = reserve(token, q, "click-0000001", 201, %{"confirm" => q["quote_id"]})["data"]
    again = reserve(token, q, "click-0000001", 201, %{"confirm" => q["quote_id"]})["data"]
    assert first["id"] == again["id"] and first["status"] == "open"
    assert first["reserved_micros"] == credits(239) and first["model"] == q["model"]

    reused = reserve(token, estimate(token, %{"operation" => "chat"}), "click-0000001", 409)

    assert reused["error"] == "idempotency_key_reused" and
             reused["details"]["hold_id"] == first["id"]
  end

  test "a missing, foreign, used or stale quote is refused with its own error", %{token: token} do
    body =
      json_body(
        request(
          :post,
          "/spend/reservations",
          %{"idempotency_key" => "click-0000009", "credits" => 5},
          token
        ),
        422
      )

    assert body["error"] == "validation_error" and body["details"]["quote_id"]

    other = log_in(Factory.insert(:account))
    q = estimate(token, %{"operation" => "chat"})
    assert reserve(other, q, "click-0000010", 404)["error"] == "quote_not_found"
    reserve(token, q, "click-0000011", 201)
    assert reserve(token, q, "click-0000012", 409)["error"] == "quote_used"

    stale = estimate(token, %{"operation" => "chat"})

    Repo.update_all(
      from(x in StabileoRepo.Schemas.AiSpendQuote, where: x.id == ^stale["quote_id"]),
      set: [micros: credits(1)]
    )

    body = reserve(token, stale, "click-0000013", 409)
    assert body["error"] == "quote_stale" and body["details"]["current_micros"] == credits(10)
  end

  test "over what is available it is 422 with the reason and alternatives", %{token: token} do
    q = estimate(token, %{"operation" => "read_plan", "sheets" => 20})
    body = reserve(token, q, "click-0000002", 422, %{"confirm" => q["quote_id"]})
    assert body["error"] == "spend_refused" and body["details"]["reason"] == "available"
    assert body["details"]["alternatives"] != []
  end

  test "a hold is read with its events, simulated end to end, closed; another account's hold is 404",
       %{token: token} do
    q = estimate(token, %{"operation" => "read_plan", "sheets" => 2})
    hold = reserve(token, q, "click-0000003", 201, %{"confirm" => q["quote_id"]})["data"]

    run =
      json_body(request(:post, "/spend/reservations/#{hold["id"]}/simulate", %{}, token), 200)[
        "data"
      ]

    assert run["status"] == "settled" and length(run["steps"]) == 2
    assert run["consumed_micros"] > 0 and run["consumed_micros"] < credits(134)

    read = json_body(request(:get, "/spend/reservations/#{hold["id"]}", %{}, token), 200)["data"]

    assert Enum.map(read["events"], & &1["kind"]) ==
             ~w(reserved executing consumed executing consumed finalized released)

    assert json_body(
             request(
               :post,
               "/spend/reservations/#{hold["id"]}/close",
               %{"outcome" => "maybe"},
               token
             ),
             422
           )["details"]["outcome"]

    other = log_in(Factory.insert(:account))

    for {method, path} <- [
          get: "/spend/reservations/#{hold["id"]}",
          post: "/spend/reservations/#{hold["id"]}/close",
          post: "/spend/reservations/#{hold["id"]}/simulate"
        ] do
      assert json_body(request(method, path, %{}, other), 404)["error"] == "not_found"
    end

    open = reserve(token, estimate(token, %{"operation" => "chat"}), "click-0000004", 201)["data"]

    closed =
      json_body(
        request(
          :post,
          "/spend/reservations/#{open["id"]}/close",
          %{"outcome" => "cancelled"},
          token
        ),
        200
      )["data"]

    assert closed["status"] == "cancelled"

    assert Phoenix.Router.route_info(
             StabileoBilling.Router,
             "POST",
             "/spend/reservations/x/consume",
             ""
           ) == :error
  end

  test "a quote and its hold name every AI service operation they cover, from one table",
       %{token: token} do
    q = estimate(token, %{"operation" => "build_model"})
    assert q["covers"] == ["edit_model", "build_shed", "build_footbridge", "build_building"]
    hold = reserve(token, q, "click-0000010", 201, %{"confirm" => q["quote_id"]})["data"]
    assert hold["covers"] == StabileoBilling.Estimates.requests("build_model")
    assert estimate(token, %{"operation" => "chat"})["covers"] == ["chat"]
  end

  test "a hold is found by the key that reserved it, so an uncertain run is looked up before it is repeated",
       %{token: token} do
    q = estimate(token, %{"operation" => "chat"})
    hold = reserve(token, q, "intent-00000001", 201)["data"]

    found =
      json_body(
        request(:get, "/spend/reservations", %{"idempotency_key" => "intent-00000001"}, token),
        200
      )["data"]

    assert found["id"] == hold["id"] and found["status"] == "open"
    assert found["covers"] == ["chat"] and Enum.map(found["events"], & &1["kind"]) == ["reserved"]

    missing =
      request(:get, "/spend/reservations", %{"idempotency_key" => "intent-00000002"}, token)

    assert json_body(missing, 404)["error"] == "not_found"

    other = log_in(Factory.insert(:account))

    foreign =
      request(:get, "/spend/reservations", %{"idempotency_key" => "intent-00000001"}, other)

    assert json_body(foreign, 404)["error"] == "not_found"

    short = request(:get, "/spend/reservations", %{"idempotency_key" => "x"}, token)
    assert json_body(short, 422)["details"]["idempotency_key"] == ["must be 8 to 100 characters"]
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
    q = estimate(token, %{"operation" => "chat"})
    hold = reserve(token, q, "click-0000005", 201)["data"]
    json_body(request(:post, "/spend/reservations/#{hold["id"]}/simulate", %{}, token), 200)

    rows = json_body(request(:get, "/spend/history", %{}, token), 200)["data"]

    assert Enum.map(rows, & &1["category"]) |> Enum.sort() ==
             ["consumed", "granted", "released", "reserved"]

    assert Enum.find(rows, &(&1["category"] == "released"))["outcome"] == "completed"

    assert Enum.all?(
             Enum.filter(rows, &(&1["category"] != "granted")),
             &(&1["hold_id"] == hold["id"])
           )
  end

  test "with billing off it is 403", %{token: token} do
    {:ok, _} = StabileoRepo.Features.set_billing_enabled(false)
    assert json_body(request(:get, "/spend", %{}, token), 403)["error"] == "billing_disabled"
  end
end
