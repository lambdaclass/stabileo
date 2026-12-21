defmodule StabileoBilling.CommercialJourneyTest do
  @moduledoc """
  The whole commercial journey in the sandbox, over HTTP as the app and the admin site make it,
  with the AI simulated on the server: plans, a simulated subscription and its credits, an AI
  operation priced, confirmed, held, run step by step on the sandbox AI route, charged what the
  server measured and released; a pack; renewal, plan change, cancellation and pause; expiry and a
  refund; the admin reading every step; and reconciliation recovering a notification that never
  arrived. After each stage the ledger, the holds and their events are conserved.
  """

  use StabileoBilling.ConnCase, async: false

  import StabileoBilling.AdminConn
  import StabileoBilling.PaddleBuilder, only: [studio_plan: 0]
  import StabileoBilling.SpendHelpers, only: [conserved!: 1]

  alias StabileoAi.Ledger
  alias StabileoBilling.{Reconcile, Simulator}
  alias StabileoRepo.Clock
  alias StabileoRepo.Schemas.{AiCreditHold, BillingSubscription, BillingTransaction}

  setup do
    StabileoBilling.DataCase.lab_top_ups()
  end

  @router StabileoBilling.Router.init([])
  @card %{"card" => "4242 4242 4242 4242", "country" => "AR"}

  defp buy(token, price_id, extra \\ %{}) do
    order =
      json_body(request(:post, "/checkout", %{"price_id" => price_id}, token), 201)["data"][
        "order"
      ]

    json_body(
      request(:post, "/simulator/orders/#{order["id"]}/pay", Map.merge(@card, extra), token),
      200
    )["data"]
  end

  defp ai_step(token, hold, step, op, text) do
    body =
      Jason.encode!(%{
        "model" => hold["model"],
        "messages" => [%{"role" => "user", "content" => text}],
        "max_completion_tokens" => 1_024
      })

    :post
    |> Plug.Test.conn("/sandbox/ai/chat/completions", body)
    |> Plug.Conn.put_req_header("content-type", "application/json")
    |> Plug.Conn.put_req_header("authorization", "Bearer #{token}")
    |> Plug.Conn.put_req_header("x-stabileo-ai-reservation", hold["id"])
    |> Plug.Conn.put_req_header("x-stabileo-ai-step", step)
    |> Plug.Conn.put_req_header("x-stabileo-ai-operation", op)
    |> Plug.Parsers.call(Plug.Parsers.init(parsers: [:json], json_decoder: Jason))
    |> then(&StabileoBilling.Router.call(&1, @router))
  end

  defp balance(account), do: Ledger.balance(account.id, "test")

  test "a user's whole commercial journey, verified from the app, the admin site and the ledger" do
    account = Factory.insert(:account)
    token = log_in(account)

    plans = json_body(request(:get, "/catalog", %{}), 200)["data"]["products"]
    pro = Enum.find(plans, &(&1["key"] == "pro"))
    pack = Enum.find(plans, &(&1["key"] == "credits_500"))
    assert is_binary(pro["price"]["id"]) and is_binary(pack["price"]["id"])

    paid = buy(token, pro["price"]["id"])
    assert paid["status"] == "completed"
    account_view = json_body(request(:get, "/account", %{}, token), 200)["data"]

    assert account_view["plan"] == "pro" and
             account_view["credits"]["balance_micros"] == credits(1_000)

    conserved!(account)

    quote =
      json_body(request(:post, "/spend/estimates", %{"operation" => "build_model"}, token), 200)[
        "data"
      ]

    assert quote["micros"] == credits(239) and quote["needs_confirmation"]
    reserve = %{"quote_id" => quote["quote_id"], "idempotency_key" => "journey-intent-1"}

    assert json_body(request(:post, "/spend/reservations", reserve, token), 409)["error"] ==
             "confirmation_required"

    hold =
      json_body(
        request(
          :post,
          "/spend/reservations",
          Map.put(reserve, "confirm", quote["quote_id"]),
          token
        ),
        201
      )["data"]

    summary = json_body(request(:get, "/spend", %{}, token), 200)["data"]
    assert summary["held_micros"] == credits(239) and summary["available_micros"] == credits(761)

    stranger = log_in(Factory.insert(:account))

    assert json_body(
             ai_step(stranger, hold, "journey-step-x", "build_building", "otra cuenta"),
             404
           )["error"] == "not_found"

    assert json_body(
             ai_step(
               token,
               %{hold | "model" => "openai/gpt-6-astra"},
               "journey-step-y",
               "build_building",
               "otro modelo"
             ),
             409
           )["error"] == "reservation_mismatch"

    charged =
      for n <- 1..3 do
        conn = ai_step(token, hold, "journey-step-#{n}", "build_building", "paso #{n}")
        assert json_body(conn, 200)["choices"]

        conn
        |> Plug.Conn.get_resp_header("x-stabileo-ai-charged-micros")
        |> hd()
        |> String.to_integer()
      end

    read = json_body(request(:get, "/spend/reservations/#{hold["id"]}", %{}, token), 200)["data"]
    assert read["consumed_micros"] == Enum.sum(charged) and read["steps"] == 3

    closed =
      json_body(
        request(
          :post,
          "/spend/reservations/#{hold["id"]}/close",
          %{"outcome" => "completed"},
          token
        ),
        200
      )["data"]

    assert closed["status"] == "settled"
    after_op = json_body(request(:get, "/spend", %{}, token), 200)["data"]

    assert after_op["held_micros"] == 0 and
             after_op["balance_micros"] == credits(1_000) - Enum.sum(charged)

    categories =
      json_body(request(:get, "/spend/history", %{}, token), 200)["data"]
      |> Enum.map(& &1["category"])
      |> Enum.frequencies()

    assert categories == %{"granted" => 1, "reserved" => 1, "consumed" => 3, "released" => 1}
    conserved!(account)

    buy(token, pack["price"]["id"])
    assert balance(account) == credits(1_500) - Enum.sum(charged)

    sub = Repo.get_by!(BillingSubscription, account_id: account.id)
    {:ok, _} = Simulator.renew(sub.id, %{})
    assert balance(account) >= credits(1_500)
    conserved!(account)

    studio = studio_plan()

    assert json_body(
             request(:post, "/subscription/change", %{"price_id" => studio.id}, token),
             200
           )["data"]

    assert json_body(request(:post, "/subscription/cancel", %{}, token), 200)["data"][
             "cancel_at_period_end"
           ]

    refute json_body(request(:post, "/subscription/reactivate", %{}, token), 200)["data"][
             "cancel_at_period_end"
           ]

    {:ok, _} = Simulator.pause(sub.id, %{})
    assert Repo.reload!(sub).status == "paused"
    conserved!(account)

    pack_txn =
      Repo.one!(
        from(t in BillingTransaction,
          where: t.account_id == ^account.id and t.kind == "credit_pack"
        )
      )

    {:ok, _} = Simulator.refund(pack_txn.id, %{"type" => "partial", "amount" => 500})
    assert Repo.reload!(pack_txn).credits_reversed_micros > 0

    Clock.set(
      DateTime.add(Repo.reload!(sub).current_period_end || DateTime.utc_now(), 400 * 86_400)
    )

    {:ok, _} = Ledger.expire_account(account.id, "test")
    assert balance(account) >= 0
    conserved!(account)

    {_admin, viewer} = admin_token("viewer")

    txns =
      json_body(admin_request(:get, "/transactions", %{"search" => account.email}, viewer), 200)[
        "data"
      ]

    assert Enum.any?(txns, &(&1["kind"] == "credit_pack")) and
             Enum.any?(txns, &(&1["kind"] == "subscription_first"))

    assert json_body(admin_request(:get, "/adjustments", %{"action" => "refund"}, viewer), 200)[
             "data"
           ] != []

    assert json_body(admin_request(:get, "/events", %{}, viewer), 200)["meta"]["total"] > 0

    [audited] =
      json_body(admin_request(:get, "/holds", %{"account_id" => account.id}, viewer), 200)["data"]

    assert audited["id"] == hold["id"] and audited["status"] == "settled"

    assert Enum.map(audited["events"], & &1["kind"]) ==
             ~w(reserved executing consumed executing consumed executing consumed finalized released)

    assert Repo.aggregate(from(h in AiCreditHold, where: h.account_id == ^account.id), :count) ==
             1

    late = Factory.insert(:account)
    late_token = log_in(late)
    buy(late_token, pack["price"]["id"], %{"delivery" => "dropped"})
    assert balance(late) == 0
    {:ok, report} = Reconcile.run()
    assert report.events.applied >= 2
    assert balance(late) == credits(500)
    conserved!(late)
  end
end
