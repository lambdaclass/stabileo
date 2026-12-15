defmodule StabileoRepo.FeaturesTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.{Features, SystemSettings}
  alias StabileoRepo.Schemas.SystemSetting

  test "user sign-in starts off when the setting was never written" do
    refute Repo.get_by(SystemSetting, key: "user_login_enabled")
    refute Features.user_login_enabled?()
  end

  test "set_user_login_enabled persists both ways, upserting one row" do
    {:ok, _} = Features.set_user_login_enabled(true)
    assert Features.user_login_enabled?()

    {:ok, _} = Features.set_user_login_enabled(false)
    refute Features.user_login_enabled?()

    assert Repo.aggregate(from(s in SystemSetting, where: s.key == "user_login_enabled"), :count) ==
             1

    assert %{"enabled" => false} = Repo.get_by!(SystemSetting, key: "user_login_enabled").value
  end

  for {flag, getter, setter} <- [
        {"usage_telemetry_enabled", :usage_telemetry_enabled?, :set_usage_telemetry_enabled},
        {"cloud_projects_enabled", :cloud_projects_enabled?, :set_cloud_projects_enabled},
        {"save_requires_account", :save_requires_account?, :set_save_requires_account},
        {"assignments_enabled", :assignments_enabled?, :set_assignments_enabled},
        {"editor_requires_account", :editor_requires_account?, :set_editor_requires_account},
        {"ai_service_enabled", :ai_service_enabled?, :set_ai_service_enabled},
        {"ai_purchases_enabled", :ai_purchases_enabled?, :set_ai_purchases_enabled}
      ] do
    test "#{flag} starts off and persists both ways" do
      refute Repo.get_by(SystemSetting, key: unquote(flag))
      refute apply(Features, unquote(getter), [])

      {:ok, _} = apply(Features, unquote(setter), [true])
      assert apply(Features, unquote(getter), [])

      {:ok, _} = apply(Features, unquote(setter), [false])
      refute apply(Features, unquote(getter), [])
      assert %{"enabled" => false} = Repo.get_by!(SystemSetting, key: unquote(flag)).value
    end
  end

  test "the cloud project limit is 1 until set, and only takes 1 to 100" do
    assert Features.cloud_projects_limit() == 1
    {:ok, _} = Features.set_cloud_projects_limit(3)
    assert Features.cloud_projects_limit() == 3
    assert %{"value" => 3} = Repo.get_by!(SystemSetting, key: "cloud_projects_limit").value
    assert_raise FunctionClauseError, fn -> Features.set_cloud_projects_limit(0) end
    {:ok, _} = SystemSettings.set("cloud_projects_limit", %{"value" => 500})
    assert Features.cloud_projects_limit() == 1
  end

  test "the markup is 50 % as the migration writes it and when unset, and the starting balance 0, each in its range" do
    assert %{"value" => 50} = Repo.get_by!(SystemSetting, key: "ai_markup_percent").value
    assert Features.ai_markup_percent() == 50
    :ok = SystemSettings.delete("ai_markup_percent")
    assert Features.ai_markup_percent() == 50
    assert Features.ai_signup_grant_micros() == 0

    {:ok, _} = Features.set_ai_markup_percent(20)
    {:ok, _} = Features.set_ai_signup_grant_micros(1_000_000)
    assert Features.ai_markup_percent() == 20
    assert %{"value" => 20} = Repo.get_by!(SystemSetting, key: "ai_markup_percent").value
    assert Features.ai_signup_grant_micros() == 1_000_000

    {:ok, _} = Features.set_ai_markup_percent(0)
    assert Features.ai_markup_percent() == 0

    assert_raise FunctionClauseError, fn -> Features.set_ai_markup_percent(501) end
    assert_raise FunctionClauseError, fn -> Features.set_ai_markup_percent(-1) end
    assert_raise FunctionClauseError, fn -> Features.set_ai_signup_grant_micros(-1) end

    {:ok, _} = SystemSettings.set("ai_markup_percent", %{"value" => 900})
    assert Features.ai_markup_percent() == 50

    {:ok, _} = SystemSettings.set("ai_markup_percent", %{"value" => "20"})
    assert Features.ai_markup_percent() == 50

    {:ok, _} = SystemSettings.set("ai_signup_grant_micros", %{"value" => -5})
    assert Features.ai_signup_grant_micros() == 0
  end

  test "a malformed value reads as off" do
    {:ok, _} = SystemSettings.set("user_login_enabled", %{"enabled" => "yes"})
    refute Features.user_login_enabled?()
  end

  describe "SystemSettings" do
    test "merge keeps keys it does not mention" do
      {:ok, _} = SystemSettings.set("merge_case", %{"a" => 1, "b" => 2})
      {:ok, _} = SystemSettings.merge("merge_case", %{"b" => 3})
      assert SystemSettings.get("merge_case") == %{"a" => 1, "b" => 3}
    end

    test "delete removes the key and a missing key is not an error" do
      {:ok, _} = SystemSettings.set("delete_case", %{"x" => true})
      assert :ok = SystemSettings.delete("delete_case")
      assert SystemSettings.get("delete_case") == nil
      assert :ok = SystemSettings.delete("delete_case")
    end
  end
end
