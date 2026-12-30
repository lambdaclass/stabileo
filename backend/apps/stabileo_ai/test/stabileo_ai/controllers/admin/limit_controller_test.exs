defmodule StabileoAi.Controllers.Admin.LimitControllerTest do
  use StabileoAi.ConnCase, async: false

  import Ecto.Query, only: [from: 2]

  alias StabileoAi.{Monitor, OpenRouterSim, ProviderWorld}
  alias StabileoRepo.Schemas.{AiLimitChange, Session}

  @usd 1_000_000

  setup do
    ProviderWorld.put_key("sk-or-secret-one")
    ProviderWorld.start()
    OpenRouterSim.put_config()
    sim = start_supervised!({OpenRouterSim, limit: 250, used: 60})
    ProviderWorld.simulate(sim)

    on_exit(fn ->
      ProviderWorld.reset_config()
      OpenRouterSim.reset_config()
    end)

    admin = Factory.insert(:admin)
    %{sim: sim, admin: admin, token: admin_log_in(admin)}
  end

  @limit %{
    "environment" => "test",
    "currency" => "usd",
    "expected_limit_micros" => 250 * @usd,
    "limit_micros" => 300 * @usd
  }

  defp change(token, params \\ %{}),
    do: admin_request(:post, "/provider/limit", Map.merge(@limit, params), token)

  defp age_sign_in(admin, minutes) do
    at = DateTime.utc_now() |> DateTime.add(-minutes, :minute) |> DateTime.truncate(:second)

    Repo.update_all(from(s in Session, where: s.account_id == ^admin.id),
      set: [authenticated_at: at]
    )
  end

  test "every route asks for an admin session" do
    app = log_in(Factory.insert(:account))

    for {method, path} <- [
          {:post, "/provider/limit"},
          {:put, "/provider/limit/raise"},
          {:delete, "/provider/limit/raise"}
        ],
        token <- [nil, "nonsense", app] do
      body = method |> admin_request(path, @limit, token) |> json_body(401)
      assert body["error"] in ["missing_token", "invalid_token"]
    end

    assert Repo.all(AiLimitChange) == []
  end

  test "a confirmed change is a 200 with the page as it is now", %{token: token} do
    body = json_body(change(token), 200)

    assert body["change"] == %{"status" => "confirmed"}
    assert body["data"]["own"]["limit"]["limit_micros"] == 300 * @usd
    assert body["data"]["own"]["limit"]["remaining_micros"] == 240 * @usd

    assert [
             %{
               "origin" => "admin",
               "status" => "confirmed",
               "by" => "Admin",
               "previous_micros" => 250_000_000,
               "requested_micros" => 300_000_000
             }
           ] = body["data"]["limits"]["changes"]
  end

  test "one that could not be confirmed is a 202, and the next waits", %{sim: sim, token: token} do
    OpenRouterSim.set(sim, mode: :not_made)
    assert json_body(change(token), 202)["change"] == %{"status" => "uncertain"}
    body = json_body(change(token), 409)
    assert body["error"] == "ai_limit_busy"
    assert is_binary(body["message"])
  end

  test "who may not, or signed in a while ago, is a 403 that says which", ctx do
    stranger = Factory.insert(:admin, email: "stranger@example.com")
    assert json_body(change(admin_log_in(stranger)), 403)["error"] == "ai_limit_not_allowed"

    age_sign_in(ctx.admin, 16)
    assert json_body(change(ctx.token), 403)["error"] == "reauthenticate"
    assert OpenRouterSim.asked(ctx.sim) == []
  end

  test "what stops it before or after sending has its own answer", %{sim: sim, token: token} do
    OpenRouterSim.set(sim, limit: 260)
    assert json_body(change(token), 409)["error"] == "ai_limit_changed"

    OpenRouterSim.set(sim, limit: 250, used: 200)

    assert json_body(change(token, %{"limit_micros" => 150 * @usd}), 422)["error"] ==
             "ai_limit_too_low"

    OpenRouterSim.set(sim, managed_label: "sk-or-v1-other")
    assert json_body(change(token), 409)["error"] == "ai_limit_wrong_key"

    OpenRouterSim.set(sim, managed_label: "sk-or-v1-abc...6ed", readable: false)
    assert json_body(change(token), 502)["error"] == "ai_limit_unread"

    OpenRouterSim.set(sim, readable: true, mode: {:refuses, 403})
    body = json_body(change(token), 502)
    assert body["error"] == "ai_limit_not_made"
    refute inspect(body) =~ "sk-or"

    OpenRouterSim.put_config(credential: nil)
    assert json_body(change(token), 409)["error"] == "ai_limits_not_configured"
  end

  test "an amount that is not one is a 422 by field", %{token: token} do
    body = json_body(change(token, %{"limit_micros" => "lots"}), 422)
    assert body["error"] == "validation_error"
    assert Map.keys(body["details"]) == ["limit_micros"]
  end

  test "no more than twenty tries an hour", %{token: token} do
    Application.put_env(:stabileo_utils, :rate_limit, true)
    StabileoUtils.RateLimit.reset()
    on_exit(fn -> Application.put_env(:stabileo_utils, :rate_limit, false) end)

    for _ <- 1..20, do: json_body(change(token, %{"limit_micros" => 0}), 422)
    assert json_body(change(token), 429)["error"] == "rate_limited"
  end

  test "the page says what each person may do, and never with what", ctx do
    :ok = Monitor.refresh()
    stranger = Factory.insert(:admin, email: "stranger@example.com")

    access = fn token ->
      json_body(admin_request(:get, "/provider", %{}, token), 200)["data"]["limits"]["access"]
    end

    assert %{
             "ready" => true,
             "allowed" => true,
             "recent" => true,
             "via" => "openrouter",
             "maximum_micros" => 500_000_000
           } = access.(ctx.token)

    assert %{"allowed" => false} = access.(admin_log_in(stranger))
    age_sign_in(ctx.admin, 16)
    assert %{"allowed" => true, "recent" => false} = access.(ctx.token)

    body = admin_request(:get, "/provider", %{}, ctx.token).resp_body

    for secret <- ["limits-secret", OpenRouterSim.hash(), "sk-or-", "Other@Example.com"],
        do: refute(body =~ secret)
  end

  describe "the automatic raise" do
    @terms %{
      "environment" => "production",
      "trigger_micros" => 30 * @usd,
      "step_micros" => 50 * @usd,
      "period_cap_micros" => 100 * @usd
    }

    defp terms do
      Map.put(
        @terms,
        "expires_at",
        DateTime.utc_now() |> DateTime.add(20, :day) |> DateTime.to_iso8601()
      )
    end

    test "is authorised, shown and turned off", %{token: token} do
      ProviderWorld.in_environment("production", fn ->
        now = DateTime.utc_now() |> DateTime.truncate(:second)
        ProviderWorld.history("production", now, 48, 0.5, 1_059)
        :ok = Monitor.tick(now)

        body = json_body(admin_request(:put, "/provider/limit/raise", terms(), token), 200)

        assert %{
                 "enabled" => true,
                 "state" => "ready",
                 "reason" => nil,
                 "step_micros" => 50_000_000,
                 "raised_micros" => 0
               } = body["data"]["limits"]["raise"]

        body = json_body(admin_request(:delete, "/provider/limit/raise", %{}, token), 200)
        assert %{"enabled" => false, "state" => "off"} = body["data"]["limits"]["raise"]
      end)
    end

    test "says what is in the way", %{token: token} do
      ProviderWorld.in_environment("production", fn ->
        :ok = Monitor.refresh()
        body = json_body(admin_request(:put, "/provider/limit/raise", terms(), token), 409)
        assert body["error"] == "ai_raise_blocked"
        assert body["details"] == %{"reason" => ["no_history"]}

        bad = Map.put(terms(), "step_micros", 0)
        body = json_body(admin_request(:put, "/provider/limit/raise", bad, token), 422)
        assert Map.keys(body["details"]) == ["step_micros"]
      end)
    end

    test "is turned off only by who may", _ctx do
      stranger = Factory.insert(:admin, email: "stranger@example.com")

      body =
        json_body(
          admin_request(:delete, "/provider/limit/raise", %{}, admin_log_in(stranger)),
          403
        )

      assert body["error"] == "ai_limit_not_allowed"
    end
  end
end
