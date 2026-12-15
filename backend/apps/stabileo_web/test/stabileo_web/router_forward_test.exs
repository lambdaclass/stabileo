defmodule StabileoWeb.RouterForwardTest do
  use StabileoWeb.ConnCase, async: true

  test "each prefix reaches the router that owns it", %{conn: conn} do
    for path <- [
          "/api/v1/projects",
          "/api/v1/assignments",
          "/api/v1/exams/K7Q2M9XWPA",
          "/api/v1/admin/projects",
          "/api/v1/admin/insights/summary",
          "/api/v1/admin/users",
          "/api/v1/ai/account",
          "/api/v1/admin/ai/summary"
        ] do
      body = conn |> get(path) |> json_response(401)
      assert body["error"] == "missing_token", "#{path} answered #{inspect(body)}"
    end

    body =
      build_conn()
      |> put_req_header("content-type", "application/json")
      |> post(
        "/api/v1/insights/events",
        Jason.encode!(%{install_id: "5f0c2c3e-8a7b", events: []})
      )
      |> json_response(202)

    assert body["enabled"] == false
  end
end
