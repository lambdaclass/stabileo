defmodule StabileoAi.Monitor.SettingsTest do
  use StabileoAi.ConnCase, async: false

  alias StabileoAi.Monitor.Settings
  alias StabileoAi.ProviderWorld
  alias StabileoRepo.Schemas.AdminAction
  alias StabileoRepo.SystemSettings

  @now ~U[2026-12-30 12:00:00Z]

  test "start with a reserve that fits each environment" do
    assert Settings.current()["reserve_micros"] == 2_000_000
    assert Settings.current()["levels"] == [70, 85, 95]
    assert Settings.current()["sample_minutes"] == 5

    ProviderWorld.in_environment("prod", fn ->
      assert Settings.current()["reserve_micros"] == 20_000_000
    end)
  end

  test "change what is named, keep the rest and are recorded with who did it" do
    admin = Factory.insert(:admin)
    {:ok, _} = Settings.update(admin, %{"levels" => [50, 75, 90]}, @now)

    {:ok, settings} =
      Settings.update(admin, %{"intervention_hours" => 24, "language" => "en"}, @now)

    assert settings["levels"] == [50, 75, 90]
    assert settings["intervention_hours"] == 24
    assert settings["language"] == "en"
    assert Settings.current() == settings

    actions = Repo.all(AdminAction)
    assert Enum.map(actions, & &1.action) == ["ai.monitor", "ai.monitor"]
    assert Enum.all?(actions, &(&1.admin_id == admin.id))
    assert Enum.any?(actions, &(&1.details == %{"levels" => [50, 75, 90]}))
  end

  test "what the operator declares carries when it was confirmed" do
    admin = Factory.insert(:admin)
    {:ok, settings} = Settings.update(admin, %{"operator" => %{"recharge" => "on"}}, @now)
    assert settings["operator"]["recharge"] == "on"
    assert settings["operator"]["confirmed_at"] == "2026-12-30T12:00:00Z"
    assert settings["operator"]["balance"] == "unknown"

    {:ok, settings} =
      Settings.update(admin, %{"operator" => %{"deputy" => true}}, DateTime.add(@now, 1, :day))

    assert settings["operator"]["recharge"] == "on"
    assert settings["operator"]["deputy"] == true
    assert settings["operator"]["confirmed_at"] == "2026-12-31T12:00:00Z"
  end

  test "refuse a value out of range or a field they do not have, and change nothing" do
    admin = Factory.insert(:admin)

    for {attrs, field} <- [
          {%{"levels" => [70, 60, 95]}, "levels"},
          {%{"levels" => [70, 85, 100]}, "levels"},
          {%{"levels" => [70]}, "levels"},
          {%{"sample_minutes" => 0}, "sample_minutes"},
          {%{"sample_minutes" => 16}, "sample_minutes"},
          {%{"reserve_micros" => -1}, "reserve_micros"},
          {%{"reserve_micros" => 1.5}, "reserve_micros"},
          {%{"language" => "fr"}, "language"},
          {%{"reserve_mircos" => 5}, "reserve_mircos"},
          {%{"operator" => %{"recharge" => "maybe"}}, "operator"},
          {%{"operator" => %{"confirmed_at" => "2030-01-01T00:00:00Z"}}, "operator"},
          {%{"operator" => %{}}, "operator"},
          {%{"operator" => "on"}, "operator"}
        ] do
      assert {:error, {:validation, errors}} = Settings.update(admin, attrs, @now)
      assert Map.keys(errors) == [field]
    end

    assert Repo.all(AdminAction) == []
    assert SystemSettings.get("ai_provider_monitor") == nil
  end

  test "a stored value nobody could have set does not break the reading" do
    {:ok, _} =
      SystemSettings.set("ai_provider_monitor", %{
        "levels" => "all",
        "sample_minutes" => 900,
        "reserve_micros" => "x",
        "operator" => []
      })

    settings = Settings.current()
    assert settings["levels"] == [70, 85, 95]
    assert settings["sample_minutes"] == 15
    assert settings["reserve_micros"] == 2_000_000
    assert settings["operator"]["recharge"] == "unknown"
  end
end
