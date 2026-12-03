defmodule StabileoWeb.Plugs.ParsersTest do
  use StabileoWeb.ConnCase, async: true

  defp post_json(conn, path, bytes) do
    conn
    |> put_req_header("content-type", "application/json")
    |> post(path, Jason.encode!(%{messages: [String.duplicate("a", bytes)]}))
  end

  test "an AI request of 9 MB is read and reaches the router", %{conn: conn} do
    body = conn |> post_json("/api/v1/ai/anthropic/v1/messages", 9_000_000) |> json_response(401)
    assert body["error"] == "missing_token"
  end

  test "an AI request over 40 MB is refused", %{conn: conn} do
    assert_error_sent(413, fn ->
      post_json(conn, "/api/v1/ai/anthropic/v1/messages", 40_000_001)
    end)
  end

  test "a payment notification keeps its body as it arrived, for the signature", %{conn: conn} do
    raw = ~s({"id":"evt_1",  "type":"x","data":{"object":{}}})

    body =
      conn
      |> put_req_header("content-type", "application/json")
      |> put_req_header("stripe-signature", "t=1,v1=00")
      |> post("/api/v1/ai/payments/stripe/webhook", raw)
      |> json_response(400)

    assert body == %{"error" => "invalid_signature"}

    kept =
      :post
      |> Plug.Test.conn("/api/v1/ai/payments/stripe/webhook", raw)
      |> put_req_header("content-type", "application/json")
      |> StabileoWeb.Plugs.Parsers.call(StabileoWeb.Plugs.Parsers.init([]))

    assert kept.private.raw_body == raw
    assert kept.body_params["id"] == "evt_1"
  end

  test "the same 9 MB anywhere else is refused", %{conn: conn} do
    assert_error_sent(413, fn -> post_json(conn, "/api/v1/projects", 9_000_000) end)
  end
end
