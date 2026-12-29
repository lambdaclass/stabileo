defmodule StabileoWeb.AutoresearchPublicRouteTest do
  use StabileoWeb.ConnCase, async: false

  alias StabileoAuth.Autoresearch.{PublicSummary, Workers}

  setup do
    Workers.reset()
    PublicSummary.invalidate()

    on_exit(fn ->
      Workers.reset()
      PublicSummary.invalidate()
    end)

    :ok
  end

  test "GET /api/v1/autoresearch/public and POST /api/v1/autoresearch/public/submissions are mounted publicly",
       %{conn: conn} do
    res =
      conn
      |> put_req_header("accept", "application/json")
      |> post("/api/v1/autoresearch/public/submissions", %{
        "category" => "solver_disagreement",
        "target" => "SAP2000 vs Stabileo — Buckling factor",
        "inputs" => "Column L = 4 m, HEB 300, P = 1200 kN",
        "expected_vs_actual" => "Critical load factor differs by 2.4%",
        "locale" => "es"
      })

    created = json_response(res, 201)
    assert created["data"]["status"] == "pending"

    status_conn =
      build_conn()
      |> put_req_header("accept", "application/json")
      |> get("/api/v1/autoresearch/public")

    body = json_response(status_conn, 200)
    assert body["data"]["queue"]["pending_submissions"] == 1
    assert is_boolean(body["data"]["engine_enabled"])
  end
end
