defmodule StabileoAi.Controllers.Admin.ProviderControllerTest do
  use StabileoAi.ConnCase, async: false

  alias StabileoAi.{Monitor, ProviderWorld}
  alias StabileoRepo.Schemas.{AdminAction, AiProviderAlert}

  setup do
    ProviderWorld.put_key("sk-or-secret-one")
    ProviderWorld.start()

    on_exit(fn ->
      ProviderWorld.reset_config()
    end)

    admin = Factory.insert(:admin)
    %{admin: admin, token: admin_log_in(admin)}
  end

  @routes [
    {:get, "/provider"},
    {:post, "/provider/refresh"},
    {:put, "/provider/settings"},
    {:post, "/provider/channel/test"},
    {:post, "/provider/alerts/00000000-0000-4000-8000-000000000000/acknowledge"}
  ]

  test "every route asks for an admin session" do
    app = log_in(Factory.insert(:account))

    for {method, path} <- @routes, token <- [nil, "nonsense", app] do
      body = method |> admin_request(path, %{}, token) |> json_body(401)
      assert body["error"] in ["missing_token", "invalid_token"]
    end

    assert ProviderWorld.messages() == []
  end

  test "answers the figures, what is missing to be covered and the settings", %{token: token} do
    ProviderWorld.set(key: ProviderWorld.key(250, 70))
    :ok = Monitor.refresh()
    data = json_body(admin_request(:get, "/provider", %{}, token), 200)["data"]

    assert data["environment"] == "test"
    assert data["available"] == true
    assert data["own"]["state"] == "ok"

    assert data["own"]["spent"] == %{
             "day" => 3_500_000,
             "week" => 20_000_000,
             "month" => 180_000_000,
             "total" => 1_180_000_000
           }

    assert data["own"]["limit"]["used_percent"] == 72.0
    assert data["own"]["limit"]["remaining_micros"] == 70_000_000
    assert data["account"]["state"] == "measured"
    assert data["account"]["balance_micros"] == 600_000_000
    assert data["peer"] == nil
    assert data["first_at_risk"] == "limit"
    assert data["settings"]["levels"] == [70, 85, 95]

    assert [%{"kind" => "usage", "level" => 70, "delivery" => "pending", "id" => _}] =
             data["alerts"]

    assert %{"key" => "responsible", "met" => false} in data["coverage"]
  end

  test "holds no secret, key name, topic nor address", %{token: token} do
    :ok = Monitor.refresh()
    body = admin_request(:get, "/provider", %{}, token).resp_body

    for secret <-
          ~w(sk-or billing-secret ntfy-secret test-topic test-escalation beat.test ntfy.test abc...6ed),
        do: refute(body =~ secret)

    refute body =~ ProviderWorld.fingerprint()
  end

  test "refresh reads OpenRouter again, and not twice within seconds", %{token: token} do
    first = json_body(admin_request(:post, "/provider/refresh", %{}, token), 200)["data"]
    assert first["own"]["limit"]["remaining_micros"] == 200_500_000
    assert ProviderWorld.readings() == 1

    json_body(admin_request(:post, "/provider/refresh", %{}, token), 200)
    assert ProviderWorld.readings() == 1
  end

  test "settings are saved, answered and recorded", %{token: token, admin: admin} do
    params = %{"levels" => [60, 80, 90], "operator" => %{"responsible" => true, "deputy" => true}}
    data = json_body(admin_request(:put, "/provider/settings", params, token), 200)["data"]

    assert data["settings"]["levels"] == [60, 80, 90]
    assert data["settings"]["operator"]["responsible"] == true
    assert %{"key" => "responsible", "met" => true} in data["coverage"]
    assert [%{action: "ai.monitor", admin_id: id}] = Repo.all(AdminAction)
    assert id == admin.id
  end

  test "settings out of range are a 422 by field", %{token: token} do
    body =
      json_body(
        admin_request(:put, "/provider/settings", %{"levels" => [90, 80, 70]}, token),
        422
      )

    assert body["error"] == "validation_error"
    assert body["details"] == %{"levels" => ["must be three rising percentages below 100"]}
    assert Repo.all(AdminAction) == []
  end

  test "an alert is acknowledged once, by whom", %{token: token, admin: admin} do
    ProviderWorld.set(key: ProviderWorld.key(250, 0))
    :ok = Monitor.refresh()
    [alert] = Repo.all(AiProviderAlert)
    path = "/provider/alerts/#{alert.id}/acknowledge"

    data = json_body(admin_request(:post, path, %{}, token), 200)["data"]
    assert [%{"acknowledged_at" => at}] = data["alerts"]
    assert is_binary(at)
    assert Repo.get!(AiProviderAlert, alert.id).acknowledged_by_id == admin.id
    json_body(admin_request(:post, path, %{}, token), 200)
  end

  test "an alert that is not open, not here or not an id is a 404", %{token: token} do
    for id <- [Ecto.UUID.generate(), "nope"] do
      body =
        json_body(admin_request(:post, "/provider/alerts/#{id}/acknowledge", %{}, token), 404)

      assert body["error"] == "not_found"
    end
  end

  test "the channel's test goes out on both topics, and says when it cannot", %{token: token} do
    data = json_body(admin_request(:post, "/provider/channel/test", %{}, token), 200)["data"]
    assert is_binary(data["channel"]["delivered_at"])
    assert Enum.map(ProviderWorld.messages(), & &1.to) == [:main, :escalation]

    ProviderWorld.set(channel: {:error, :connection})

    assert json_body(admin_request(:post, "/provider/channel/test", %{}, token), 502)["error"] ==
             "ai_channel_failed"

    ProviderWorld.put_config(topic: nil, escalation_topic: nil)
    body = json_body(admin_request(:post, "/provider/channel/test", %{}, token), 409)
    assert body["error"] == "ai_channel_not_configured"
  end

  test "a monitor that cannot read does not stop the rest of the admin site", %{token: token} do
    ProviderWorld.set(
      key: {:error, :timeout},
      credits: {:error, :timeout},
      channel: {:error, :timeout}
    )

    ExUnit.CaptureLog.capture_log(fn -> :ok = Monitor.refresh() end)

    data = json_body(admin_request(:get, "/provider", %{}, token), 200)["data"]
    assert data["own"]["state"] == "stale"
    assert data["own"]["spent"] == nil
    assert data["own"]["failure"] == "timeout"
    assert json_body(admin_request(:get, "/summary", %{}, token), 200)["data"] == []
    assert json_body(admin_request(:get, "/model", %{}, token), 200)["data"]["available"] == true
  end

  test "without a key it says there is none", %{token: token} do
    ProviderWorld.put_key(nil)
    data = json_body(admin_request(:get, "/provider", %{}, token), 200)["data"]
    assert data["available"] == false
    assert data["own"] == nil
    assert data["first_at_risk"] == nil
  end
end
