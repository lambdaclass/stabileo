defmodule StabileoWeb.HoldTest do
  use StabileoWeb.ConnCase, async: false

  alias StabileoRepo.{Hold, Repo}
  alias StabileoRepo.Schemas.PrivacyRequest

  setup do
    Hold.hold!(:ledger_missing)
    on_exit(&Hold.reset/0)
  end

  test "a held node answers 503 to everything but the reception of privacy requests", %{
    conn: conn
  } do
    for {method, path} <- [
          {:get, "/api/v1/community"},
          {:post, "/api/v1/auth/login"},
          {:get, "/api/v1/projects"},
          {:post, "/api/v1/marketing/activity"},
          {:post, "/api/v1/insights/events"},
          {:post, "/api/v1/privacy/erasure"},
          {:get, "/api/v1/admin/privacy/requests"},
          {:get, "/api/v1/privacy/requests"},
          {:post, "/api/v1/privacy/requests/x"}
        ] do
      held = dispatch(conn, @endpoint, method, path, %{})
      assert {path, json_response(held, 503)["error"]} == {path, "service_held"}
      assert get_resp_header(held, "retry-after") == ["300"]
    end

    body = conn |> get("/api/v1/health") |> json_response(503)
    assert body["status"] == "fail"
    assert body["checks"]["privacy_gate"] == %{"status" => "held"}
    refute inspect(body) =~ "ledger"

    sent =
      post(conn, "/api/v1/privacy/requests", %{
        "kind" => "cancellation",
        "email" => "held@example.invalid"
      })

    assert %{"data" => %{"reference" => reference}} = json_response(sent, 201)
    assert Repo.get_by!(PrivacyRequest, reference: reference).status == "received"
  end

  test "maintenance does nothing while held" do
    assert StabileoInsights.Retention.run() == 0
    assert StabileoAssignments.Retention.run() == 0
    parent = self()
    spawn_link(fn -> Hold.when_open(fn -> send(parent, :synced) end, 5) end)
    refute_receive :synced, 50
    Hold.open!()
    assert_receive :synced, 1_000
  end

  test "opening lets everything through", %{conn: conn} do
    Hold.open!()
    assert conn |> get("/api/v1/health") |> json_response(200)
    assert conn |> get("/api/v1/projects") |> json_response(401)
  end
end
