defmodule StabileoBilling.ReviewDemoTest do
  @moduledoc """
  The ten-minute review demo (`docs/billing/review-demo.md`), step by step over HTTP with
  synthetic data and the simulated provider: every figure the guide quotes is asserted here, so
  the guide cannot drift from what the sandbox does.
  """

  use StabileoBilling.ConnCase, async: false

  import Ecto.Query
  import StabileoBilling.AdminConn
  import StabileoBilling.SpendHelpers, only: [conserved!: 1]

  alias StabileoRepo.Schemas.{AiCreditHold, AiLedgerEntry, AiRequest, BillingTransaction}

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

  defp reserve(token, operation, key) do
    q =
      json_body(request(:post, "/spend/estimates", %{"operation" => operation}, token), 200)[
        "data"
      ]

    params = %{"quote_id" => q["quote_id"], "idempotency_key" => key, "confirm" => q["quote_id"]}
    {q, request(:post, "/spend/reservations", params, token)}
  end

  defp at(token, account) do
    s = json_body(request(:get, "/spend", %{}, token), 200)["data"]
    usage = from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == "usage")

    %{
      balance: s["balance_micros"],
      held: s["held_micros"],
      ai_steps: Repo.aggregate(usage, :count),
      real_ai_requests: Repo.aggregate(AiRequest, :count)
    }
  end

  defp simulate(token, hold),
    do:
      json_body(request(:post, "/spend/reservations/#{hold["id"]}/simulate", %{}, token), 200)[
        "data"
      ]

  test "the review demo, with the figures its guide quotes" do
    account = Factory.insert(:account)
    token = log_in(account)
    {_staff, manager} = admin_token("manager")

    lab =
      admin_request(
        :put,
        "/policy",
        %{
          "mode" => "test",
          "policy" => %{"top_ups" => "anyone"},
          "reason" => "review demo: lab top-ups"
        },
        manager
      )

    assert json_body(lab, 200)["data"]["top_ups"] == "anyone" or
             json_body(lab, 200)["data"]["policy"]["top_ups"] == "anyone"

    products = json_body(request(:get, "/catalog", %{}), 200)["data"]["products"]
    pro = Enum.find(products, &(&1["key"] == "pro"))
    pack = Enum.find(products, &(&1["key"] == "credits_500"))

    assert at(token, account) == %{balance: 0, held: 0, ai_steps: 0, real_ai_requests: 0}

    assert buy(token, pro["price"]["id"])["status"] == "completed"
    assert at(token, account) == %{balance: 10_000_000, held: 0, ai_steps: 0, real_ai_requests: 0}

    {q, conn} = reserve(token, "build_model", "demo-build-0001")
    assert q["micros"] == 2_390_000 and q["needs_confirmation"]
    build = json_body(conn, 201)["data"]

    assert at(token, account) == %{
             balance: 10_000_000,
             held: 2_390_000,
             ai_steps: 0,
             real_ai_requests: 0
           }

    run = simulate(token, build)

    assert run["status"] == "settled" and
             Enum.map(run["steps"], & &1["charged_micros"]) == [8_055, 7_020, 6_413]

    assert at(token, account) == %{balance: 9_978_512, held: 0, ai_steps: 3, real_ai_requests: 0}

    json_body(request(:put, "/spend/limits", %{"per_operation_cap_credits" => 100}, token), 200)

    refused =
      json_body(request(:post, "/spend/estimates", %{"operation" => "build_model"}, token), 200)[
        "data"
      ]

    assert refused["fits"] == false and refused["blocked_by"] == "per_operation_cap"
    {_q, conn} = reserve(token, "build_model", "demo-build-0002")
    assert json_body(conn, 422)["details"]["reason"] == "per_operation_cap"
    assert at(token, account) == %{balance: 9_978_512, held: 0, ai_steps: 3, real_ai_requests: 0}

    {_q, conn} = reserve(token, "chat", "demo-chat-0001")
    chat = json_body(conn, 201)["data"]
    first = simulate(token, chat)
    again = simulate(token, chat)
    assert Enum.map(first["steps"], & &1["charged_micros"]) == [6_561]
    assert Enum.map(again["steps"], & &1["replayed"]) == [true]

    assert Repo.aggregate(from(h in AiCreditHold, where: h.account_id == ^account.id), :count) ==
             2

    assert at(token, account) == %{balance: 9_971_951, held: 0, ai_steps: 4, real_ai_requests: 0}

    buy(token, pack["price"]["id"])
    assert at(token, account) == %{balance: 14_971_951, held: 0, ai_steps: 4, real_ai_requests: 0}

    assert json_body(request(:post, "/subscription/cancel", %{}, token), 200)["data"][
             "cancel_at_period_end"
           ]

    assert at(token, account) == %{balance: 14_971_951, held: 0, ai_steps: 4, real_ai_requests: 0}

    pack_txn =
      Repo.one!(
        from(t in BillingTransaction,
          where: t.account_id == ^account.id and t.kind == "credit_pack"
        )
      )

    refund =
      admin_request(
        :post,
        "/transactions/#{pack_txn.id}/refunds",
        %{"type" => "full", "reason" => "demo: refund of the pack"},
        manager
      )

    assert json_body(refund, 202)["data"]["status"] == "approved"
    assert Repo.reload!(pack_txn).credits_reversed_micros == 5_000_000
    assert at(token, account) == %{balance: 9_971_951, held: 0, ai_steps: 4, real_ai_requests: 0}

    buy(token, pack["price"]["id"], %{"delivery" => "dropped"})
    assert at(token, account) == %{balance: 9_971_951, held: 0, ai_steps: 4, real_ai_requests: 0}
    report = json_body(admin_request(:post, "/reconcile", %{}, manager), 200)["data"]
    assert report["events"]["applied"] >= 2
    assert at(token, account) == %{balance: 14_971_951, held: 0, ai_steps: 4, real_ai_requests: 0}
    conserved!(account)
  end
end
