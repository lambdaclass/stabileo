defmodule StabileoWeb.HealthControllerTest do
  use StabileoWeb.ConnCase, async: false

  alias StabileoPrivacy.{Drill, MemoryStore, Register}

  test "GET /api/v1/health reports a reachable, migrated database", %{conn: conn} do
    body = conn |> get("/api/v1/health") |> json_response(200)

    assert body["status"] == "pass"
    assert body["version"] == StabileoUtils.BuildInfo.version()
    assert body["checks"]["database"]["status"] == "pass"
    assert body["checks"]["migrations"] == %{"status" => "pass", "pending" => 0}
  end

  test "a register that does not answer is a warning that changes nothing else", %{conn: conn} do
    register = fn ->
      body = conn |> get("/api/v1/health") |> json_response(200)
      assert body["status"] == "pass"
      body["checks"]["privacy_register"]
    end

    assert register.() == %{"status" => "off"}
    Drill.configure()
    Drill.register()
    assert register.() == %{"status" => "pass"}
    MemoryStore.down()

    StabileoRepo.Repo.update_all("privacy_register_state",
      set: [beat_at: ~N[2026-01-01 00:00:00]]
    )

    assert {:error, _} = Register.sync()
    assert register.() == %{"status" => "warn"}
  end

  test "every response carries the app version", %{conn: conn} do
    conn = get(conn, "/api/v1/health")
    assert get_resp_header(conn, "x-app-version") == [StabileoUtils.BuildInfo.version()]
  end
end
