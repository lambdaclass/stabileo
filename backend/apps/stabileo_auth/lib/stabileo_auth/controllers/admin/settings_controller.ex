defmodule StabileoAuth.Controllers.Admin.SettingsController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.{AdminAudit, Consents}
  alias StabileoRepo.Features

  @flags %{
    "user_login_enabled" => &Features.set_user_login_enabled/1,
    "usage_telemetry_enabled" => &Features.set_usage_telemetry_enabled/1,
    "cloud_projects_enabled" => &Features.set_cloud_projects_enabled/1,
    "save_requires_account" => &Features.set_save_requires_account/1,
    "assignments_enabled" => &Features.set_assignments_enabled/1,
    "editor_requires_account" => &Features.set_editor_requires_account/1,
    "ai_service_enabled" => &Features.set_ai_service_enabled/1,
    "ai_purchases_enabled" => &Features.set_ai_purchases_enabled/1
  }
  @numbers %{
    "cloud_projects_limit" => &Features.set_cloud_projects_limit/1,
    "ai_token_value_micros" => &Features.set_ai_token_value_micros/1,
    "ai_signup_grant_micros" => &Features.set_ai_signup_grant_micros/1
  }
  @ranges %{
    "cloud_projects_limit" => &Features.cloud_projects_limit_range/0,
    "ai_token_value_micros" => &Features.ai_token_value_micros_range/0,
    "ai_signup_grant_micros" => &Features.ai_signup_grant_micros_range/0
  }
  @settings Map.merge(@flags, @numbers)

  def show(conn, _params), do: json(conn, %{data: settings()})

  def update(conn, params) do
    changes = Map.take(params, Map.keys(@settings))

    with :ok <- validate(changes),
         {:ok, _} <-
           AdminAudit.run(conn.assigns.current_account, "settings.update", fn ->
             audited_write(changes)
           end) do
      json(conn, %{data: settings()})
    end
  end

  defp audited_write(changes) do
    with :ok <- write(changes), do: {:ok, nil, {"settings", "flags"}, changes}
  end

  defp validate(changes) when map_size(changes) == 0 do
    {:error, {:validation, Map.new(@settings, fn {key, _} -> {key, [invalid(key, nil)]} end)}}
  end

  defp validate(changes) do
    errors =
      for {key, value} <- changes, message = invalid(key, value), into: %{}, do: {key, [message]}

    if errors == %{}, do: :ok, else: {:error, {:validation, errors}}
  end

  defp invalid(key, value) do
    case Map.fetch(@ranges, key) do
      {:ok, range} -> invalid_number(value, range.())
      :error -> unless(is_boolean(value), do: "must be true or false")
    end
  end

  defp invalid_number(value, range) do
    unless is_integer(value) and value in range,
      do: "must be a whole number from #{range.first} to #{range.last}"
  end

  defp write(changes) do
    Enum.reduce_while(changes, :ok, fn {key, value}, :ok ->
      case Map.fetch!(@settings, key).(value) do
        {:ok, _} -> {:cont, :ok}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
  end

  defp settings do
    %{
      user_login_enabled: Features.user_login_enabled?(),
      usage_telemetry_enabled: Features.usage_telemetry_enabled?(),
      cloud_projects_enabled: Features.cloud_projects_enabled?(),
      save_requires_account: Features.save_requires_account?(),
      assignments_enabled: Features.assignments_enabled?(),
      editor_requires_account: Features.editor_requires_account?(),
      cloud_projects_limit: Features.cloud_projects_limit(),
      ai_service_enabled: Features.ai_service_enabled?(),
      ai_purchases_enabled: Features.ai_purchases_enabled?(),
      ai_token_value_micros: Features.ai_token_value_micros(),
      ai_signup_grant_micros: Features.ai_signup_grant_micros(),
      terms_version: Consents.terms_version()
    }
  end
end
