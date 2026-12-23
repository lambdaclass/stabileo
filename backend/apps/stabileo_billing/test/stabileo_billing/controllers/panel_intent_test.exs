defmodule StabileoBilling.Controllers.PanelIntentTest do
  @moduledoc """
  The AI panel's intents as the server counts them, over HTTP and in the order the browser sends
  requests: one hold per intent however often it is clicked or retried, each step charged once,
  what a person abandons released, and the books balanced after every case.
  """

  use StabileoBilling.ConnCase, async: false

  import Ecto.Query
  import StabileoBilling.SpendHelpers, only: [grant: 2, conserved!: 1]

  alias StabileoAi.Holds
  alias StabileoRepo.Clock
  alias StabileoRepo.Schemas.{AiCreditHold, AiCreditLot, AiLedgerEntry, AiRequest, AiSpendQuote}

  @router StabileoBilling.Router.init([])

  setup do
    account = Factory.insert(:account)
    grant(account, 1_000)
    on_exit(fn -> Clock.reset() end)
    {:ok, account: account, token: log_in(account)}
  end

  defp priced(token, op),
    do: json_body(request(:post, "/spend/estimates", %{"operation" => op}, token), 200)["data"]

  defp reserve(token, q, key, status \\ 201),
    do:
      json_body(
        request(
          :post,
          "/spend/reservations",
          %{"quote_id" => q["quote_id"], "idempotency_key" => key, "confirm" => q["quote_id"]},
          token
        ),
        status
      )

  defp lookup(token, key),
    do: request(:get, "/spend/reservations", %{"idempotency_key" => key}, token)

  defp close(token, id, outcome),
    do:
      json_body(
        request(:post, "/spend/reservations/#{id}/close", %{"outcome" => outcome}, token),
        200
      )["data"]

  defp unheld(token) do
    :post
    |> Plug.Test.conn(
      "/sandbox/ai/chat/completions",
      Jason.encode!(%{"model" => "x", "messages" => [%{"role" => "user", "content" => "hola"}]})
    )
    |> Plug.Conn.put_req_header("content-type", "application/json")
    |> Plug.Conn.put_req_header("accept", "application/json")
    |> Plug.Conn.put_req_header("authorization", "Bearer #{token}")
    |> Plug.Conn.put_req_header("x-stabileo-ai-operation", "other")
    |> Plug.Parsers.call(Plug.Parsers.init(parsers: [:json], json_decoder: Jason))
    |> then(&StabileoBilling.Router.call(&1, @router))
  end

  defp step(token, hold, step_key, op \\ "edit_model", text \\ "una viga de 6 m") do
    body = %{
      "model" => hold["model"],
      "messages" => [%{"role" => "user", "content" => text}],
      "max_completion_tokens" => 512
    }

    conn =
      :post
      |> Plug.Test.conn("/sandbox/ai/chat/completions", Jason.encode!(body))
      |> Plug.Conn.put_req_header("content-type", "application/json")
      |> Plug.Conn.put_req_header("accept", "application/json")
      |> then(fn c ->
        if token, do: Plug.Conn.put_req_header(c, "authorization", "Bearer #{token}"), else: c
      end)
      |> Plug.Conn.put_req_header("x-stabileo-ai-reservation", hold["id"])
      |> Plug.Conn.put_req_header("x-stabileo-ai-step", step_key)
      |> Plug.Conn.put_req_header("x-stabileo-ai-operation", op)
      |> Plug.Parsers.call(Plug.Parsers.init(parsers: [:json], json_decoder: Jason))

    StabileoBilling.Router.call(conn, @router)
  end

  defp counts(account) do
    holds = from(h in AiCreditHold, where: h.account_id == ^account.id)
    usage = from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == "usage")

    %{
      holds: Repo.aggregate(holds, :count),
      usage: Repo.aggregate(usage, :count),
      lots: Repo.aggregate(from(l in AiCreditLot, where: l.account_id == ^account.id), :count),
      requests: Repo.aggregate(AiRequest, :count)
    }
  end

  defp summary(token), do: json_body(request(:get, "/spend", %{}, token), 200)["data"]

  test "a double click and a lost reservation answer reach one hold; a second genuine intent is a second hold",
       %{account: account, token: token} do
    q = priced(token, "build_model")
    first = reserve(token, q, "panel-intent-0001")["data"]
    again = reserve(token, q, "panel-intent-0001")["data"]
    assert first["id"] == again["id"] and first["covers"] |> Enum.member?("edit_model")
    assert counts(account).holds == 1
    assert summary(token)["held_micros"] == first["reserved_micros"]

    other = reserve(token, priced(token, "build_model"), "panel-intent-0002")["data"]
    assert other["id"] != first["id"] and counts(account).holds == 2
    assert summary(token)["held_micros"] == first["reserved_micros"] + other["reserved_micros"]
    conserved!(account)
  end

  test "an answer lost after a step was charged: the retry looks the hold up, the same step replays uncharged, the run finishes and the rest is released",
       %{account: account, token: token} do
    before = summary(token)
    hold = reserve(token, priced(token, "build_model"), "panel-intent-0003")["data"]

    charged = json_body(step(token, hold, "panel-intent-0003:1"), 200)
    assert counts(account).usage == 1

    found = json_body(lookup(token, "panel-intent-0003"), 200)["data"]
    assert found["id"] == hold["id"] and found["status"] == "open"

    replay = step(token, hold, "panel-intent-0003:1")
    assert json_body(replay, 200) == charged
    assert Plug.Conn.get_resp_header(replay, "x-stabileo-ai-replayed") == ["true"]
    assert counts(account).usage == 1

    json_body(step(token, hold, "panel-intent-0003:2", "edit_model", "corregí la llamada"), 200)
    assert counts(account).usage == 2

    settled = close(token, hold["id"], "completed")
    assert settled["status"] == "settled"
    after_run = summary(token)
    assert after_run["held_micros"] == 0

    assert after_run["balance_micros"] ==
             before["balance_micros"] - Repo.get!(AiCreditHold, hold["id"]).consumed_micros

    assert counts(account).requests == 0
    conserved!(account)
  end

  test "without a session, under another account, with a reused key or for a request it does not cover: refused, nothing charged",
       %{account: account, token: token} do
    hold = reserve(token, priced(token, "chat"), "panel-intent-0004")["data"]

    assert json_body(step(nil, hold, "panel-intent-0004:1", "chat"), 401)["error"] ==
             "missing_token"

    stranger = log_in(Factory.insert(:account))

    assert json_body(step(stranger, hold, "panel-intent-0004:1", "chat"), 404)["error"] ==
             "not_found"

    assert json_body(lookup(stranger, "panel-intent-0004"), 404)["error"] == "not_found"

    mismatch = json_body(step(token, hold, "panel-intent-0004:1", "edit_model"), 409)
    assert mismatch["error"] == "reservation_mismatch"

    reused = reserve(token, priced(token, "build_model"), "panel-intent-0004", 409)
    assert reused["error"] == "idempotency_key_reused"

    assert counts(account).usage == 0 and counts(account).holds == 1

    assert Holds.events(Repo.get!(AiCreditHold, hold["id"])) |> Enum.map(& &1.kind) == [
             "reserved"
           ]

    conserved!(account)
  end

  test "cancelled while confirming: a quote, no hold; abandoned after another project or request: released as cancelled",
       %{account: account, token: token} do
    q = priced(token, "build_model")
    assert Repo.get!(AiSpendQuote, q["quote_id"])
    assert counts(account).holds == 0
    assert json_body(lookup(token, "panel-intent-0005"), 404)["error"] == "not_found"

    hold = reserve(token, priced(token, "build_model"), "panel-intent-0006")["data"]
    assert summary(token)["held_micros"] == hold["reserved_micros"]
    found = json_body(lookup(token, "panel-intent-0006"), 200)["data"]
    assert close(token, found["id"], "cancelled")["status"] == "cancelled"
    assert summary(token)["held_micros"] == 0
    assert json_body(lookup(token, "panel-intent-0006"), 200)["data"]["status"] == "cancelled"
    assert counts(account).usage == 0
    conserved!(account)
  end

  test "an intent retried after its hold ran out: found expired, its steps refused, everything back",
       %{account: account, token: token} do
    start = Clock.utc_now()
    Clock.set(start)
    before = summary(token)
    hold = reserve(token, priced(token, "chat"), "panel-intent-0007")["data"]
    Clock.set(DateTime.add(start, 31 * 60))

    assert json_body(step(token, hold, "panel-intent-0007:1", "chat"), 409)["error"] ==
             "hold_closed"

    assert json_body(lookup(token, "panel-intent-0007"), 200)["data"]["status"] == "expired"
    after_expiry = summary(token)
    assert after_expiry["held_micros"] == 0
    assert after_expiry["balance_micros"] == before["balance_micros"]
    assert counts(account).usage == 0
    conserved!(account)
  end

  test "two operations at once, each on its own hold: every step charged once, to its own hold, nothing crossed",
       %{account: account, token: token} do
    a = reserve(token, priced(token, "build_model"), "panel-intent-0101")["data"]
    b = reserve(token, priced(token, "chat"), "panel-intent-0102")["data"]

    results =
      [
        {a, "panel-intent-0101:1", "edit_model"},
        {b, "panel-intent-0102:1", "chat"},
        {a, "panel-intent-0101:2", "edit_model"},
        {b, "panel-intent-0102:2", "chat"},
        {a, "panel-intent-0101:1", "edit_model"},
        {b, "panel-intent-0102:1", "chat"}
      ]
      |> Enum.map(fn {hold, key, op} ->
        Task.async(fn -> step(token, hold, key, op).status end)
      end)
      |> Enum.map(&Task.await(&1, 15_000))

    assert Enum.all?(results, &(&1 == 200))

    for {hold, prefix} <- [{a, "panel-intent-0101"}, {b, "panel-intent-0102"}] do
      source = "hold:" <> hold["id"]

      keys =
        Repo.all(
          from(e in AiLedgerEntry,
            where: e.source == ^source and e.kind == "usage",
            select: e.external_id
          )
        )

      assert Enum.sort(keys) == [prefix <> ":1", prefix <> ":2"]
    end

    assert counts(account).usage == 4
    conserved!(account)
  end

  test "a session renewed mid-run sends the same step under a new token and it replays; another account cannot touch the open hold, which runs out and is released",
       %{account: account, token: token} do
    hold = reserve(token, priced(token, "chat"), "panel-intent-0201")["data"]
    first = json_body(step(token, hold, "panel-intent-0201:1", "chat"), 200)
    renewed = log_in(account)
    assert renewed != token
    assert json_body(step(renewed, hold, "panel-intent-0201:1", "chat"), 200) == first
    assert counts(account).usage == 1

    other = Factory.insert(:account)
    grant(other, 100)
    stranger = log_in(other)

    assert json_body(step(stranger, hold, "panel-intent-0201:2", "chat"), 404)["error"] ==
             "not_found"

    assert json_body(
             request(
               :post,
               "/spend/reservations/#{hold["id"]}/close",
               %{"outcome" => "cancelled"},
               stranger
             ),
             404
           )["error"] == "not_found"

    start = Clock.utc_now()
    Clock.set(DateTime.add(start, 31 * 60))
    assert json_body(lookup(token, "panel-intent-0201"), 200)["data"]["status"] == "expired"
    assert summary(token)["held_micros"] == 0
    assert counts(other).usage == 0 and counts(other).holds == 0
    conserved!(account)
    conserved!(other)
  end

  test "a call without a hold during a held run is refused by the sandbox route and charges nothing",
       %{account: account, token: token} do
    hold = reserve(token, priced(token, "build_model"), "panel-intent-0301")["data"]
    json_body(step(token, hold, "panel-intent-0301:1"), 200)
    body = json_body(unheld(token), 422)
    assert body["error"] == "validation_error"
    assert counts(account).usage == 1 and counts(account).requests == 0
    conserved!(account)
  end
end
