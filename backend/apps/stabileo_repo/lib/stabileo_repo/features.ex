defmodule StabileoRepo.Features do
  @moduledoc """
  Global feature flags, read from `system_settings` so admins flip them live
  without a redeploy.
  """

  alias StabileoRepo.SystemSettings

  @user_login "user_login_enabled"
  @usage_telemetry "usage_telemetry_enabled"
  @cloud_projects "cloud_projects_enabled"
  @save_requires_account "save_requires_account"
  @assignments "assignments_enabled"
  @editor_requires_account "editor_requires_account"
  @cloud_projects_limit "cloud_projects_limit"
  @cloud_projects_limit_range 1..100
  @research_downloads "research_downloads_enabled"
  @identifier_retention "privacy_identifier_retention_days"
  @backup_retention "privacy_backup_retention_days"
  @self_service "privacy_self_service_enabled"
  @retention_range 1..3650
  @ai_service "ai_service_enabled"
  @ai_purchases "ai_purchases_enabled"
  @ai_markup_percent "ai_markup_percent"
  @ai_markup_percent_range 0..500
  @ai_signup_grant_micros "ai_signup_grant_micros"
  @ai_signup_grant_micros_range 0..100_000_000
  @ai_model "ai_model"
  @ai_markup_percent_default 50
  @ai_credit_policy "ai_credit_policy"
  @billing_enabled "billing_enabled"
  @billing_sales "billing_sales"
  @billing_sales_states ~w(closed staff open)

  @doc "Off when the row is unset or unreadable."
  def user_login_enabled? do
    SystemSettings.get_flag(@user_login, false) == true
  rescue
    _ -> false
  end

  def set_user_login_enabled(enabled) when is_boolean(enabled) do
    SystemSettings.set_flag(
      @user_login,
      enabled,
      "Product user sign-up and sign-in (existing sessions keep working when off)"
    )
  end

  def usage_telemetry_enabled? do
    SystemSettings.get_flag(@usage_telemetry, false) == true
  rescue
    _ -> false
  end

  def set_usage_telemetry_enabled(enabled) when is_boolean(enabled) do
    SystemSettings.set_flag(
      @usage_telemetry,
      enabled,
      "Store anonymous usage events from browsers whose users opted in"
    )
  end

  def cloud_projects_enabled? do
    SystemSettings.get_flag(@cloud_projects, false) == true
  rescue
    _ -> false
  end

  def set_cloud_projects_enabled(enabled) when is_boolean(enabled) do
    SystemSettings.set_flag(
      @cloud_projects,
      enabled,
      "Signed-in users may save, open and delete projects in the cloud"
    )
  end

  def save_requires_account? do
    SystemSettings.get_flag(@save_requires_account, false) == true
  rescue
    _ -> false
  end

  def set_save_requires_account(enabled) when is_boolean(enabled) do
    SystemSettings.set_flag(
      @save_requires_account,
      enabled,
      "Saving or exporting a model asks the user to sign in first"
    )
  end

  def assignments_enabled? do
    SystemSettings.get_flag(@assignments, false) == true
  rescue
    _ -> false
  end

  def set_assignments_enabled(enabled) when is_boolean(enabled) do
    SystemSettings.set_flag(
      @assignments,
      enabled,
      "Signed-in users may share Educational exercises as homework or timed exams"
    )
  end

  def editor_requires_account? do
    SystemSettings.get_flag(@editor_requires_account, false) == true
  rescue
    _ -> false
  end

  def set_editor_requires_account(enabled) when is_boolean(enabled) do
    SystemSettings.set_flag(
      @editor_requires_account,
      enabled,
      "Opening the editor asks the user to sign in first"
    )
  end

  @doc "1 when unset or unreadable."
  def cloud_projects_limit do
    case SystemSettings.get(@cloud_projects_limit) do
      %{"value" => n} when is_integer(n) and n in @cloud_projects_limit_range -> n
      _ -> 1
    end
  rescue
    _ -> 1
  end

  def cloud_projects_limit_range, do: @cloud_projects_limit_range

  def set_cloud_projects_limit(n) when is_integer(n) and n in @cloud_projects_limit_range do
    SystemSettings.set(
      @cloud_projects_limit,
      %{"value" => n},
      "How many cloud projects one account may keep"
    )
  end

  @doc "Off when unset: what the research option promises is not checked on a downloaded project."
  def research_downloads_enabled? do
    SystemSettings.get_flag(@research_downloads, false) == true
  rescue
    _ -> false
  end

  def set_research_downloads_enabled(enabled) when is_boolean(enabled) do
    SystemSettings.set_flag(
      @research_downloads,
      enabled,
      "Admins may download the content of projects whose owners allow research"
    )
  end

  @doc "Days a closed privacy request keeps its contact address and notes; 30 when unset."
  def privacy_identifier_retention_days, do: days_setting(@identifier_retention, 30)

  @doc "Days an erased account stays in `erased_accounts`; must cover the backups' real retention. 35 when unset."
  def privacy_backup_retention_days, do: days_setting(@backup_retention, 35)

  def retention_range, do: @retention_range

  @doc """
  Whether people erase their account from the profile. On when unset. Off, the profile gives the
  mail address instead and the admin site keeps doing it, by the same steps.
  """
  def privacy_self_service?, do: SystemSettings.get_flag(@self_service, true) == true

  def set_privacy_self_service(enabled) when is_boolean(enabled),
    do: SystemSettings.set_flag(@self_service, enabled, "Erasure of the account from the profile")

  def set_privacy_identifier_retention_days(n) when is_integer(n) and n in @retention_range,
    do:
      SystemSettings.set(
        @identifier_retention,
        %{"value" => n},
        "Days a closed privacy request keeps its contact address"
      )

  def set_privacy_backup_retention_days(n) when is_integer(n) and n in @retention_range,
    do:
      SystemSettings.set(
        @backup_retention,
        %{"value" => n},
        "Days an erased account is remembered to erase it again after a restore"
      )

  defp days_setting(key, default) do
    case SystemSettings.get(key) do
      %{"value" => n} when is_integer(n) and n in @retention_range -> n
      _ -> default
    end
  rescue
    _ -> default
  end

  def ai_service_enabled? do
    SystemSettings.get_flag(@ai_service, false) == true
  rescue
    _ -> false
  end

  def set_ai_service_enabled(enabled) when is_boolean(enabled) do
    SystemSettings.set_flag(
      @ai_service,
      enabled,
      "Signed-in users may use Stabileo AI on their prepaid balance"
    )
  end

  def ai_purchases_enabled? do
    SystemSettings.get_flag(@ai_purchases, false) == true
  rescue
    _ -> false
  end

  def set_ai_purchases_enabled(enabled) when is_boolean(enabled) do
    SystemSettings.set_flag(
      @ai_purchases,
      enabled,
      "Signed-in users may buy Stabileo AI balance"
    )
  end

  @doc """
  The percent added to what OpenRouter charges for each AI request: 50 when unset or unreadable,
  so a request takes 1.5 times its cost.
  """
  def ai_markup_percent,
    do: number(@ai_markup_percent, @ai_markup_percent_range, @ai_markup_percent_default)

  def ai_markup_percent_range, do: @ai_markup_percent_range

  def set_ai_markup_percent(n) when is_integer(n) and n in @ai_markup_percent_range do
    SystemSettings.set(
      @ai_markup_percent,
      %{"value" => n},
      "Percent added to what OpenRouter charges for each AI request"
    )
  end

  @doc "0 when unset or unreadable."
  def ai_signup_grant_micros, do: number(@ai_signup_grant_micros, @ai_signup_grant_micros_range)

  def ai_signup_grant_micros_range, do: @ai_signup_grant_micros_range

  def set_ai_signup_grant_micros(n)
      when is_integer(n) and n in @ai_signup_grant_micros_range do
    SystemSettings.set(
      @ai_signup_grant_micros,
      %{"value" => n},
      "AI balance, in micro-dollars, an account gets the first time it uses Stabileo AI"
    )
  end

  @doc "The model staff chose, or nil when none was chosen or it cannot be read."
  def ai_model do
    case SystemSettings.get(@ai_model) do
      %{"value" => model} when is_binary(model) -> model
      _ -> nil
    end
  rescue
    _ -> nil
  end

  def set_ai_model(model) when is_binary(model) do
    SystemSettings.set(@ai_model, %{"value" => model}, "The model Stabileo AI runs on")
  end

  @doc """
  The staff's changes to the credit policy of a mode, `%{}` when none or unreadable
  (`StabileoAi.CreditPolicy`). `live` and `test` are kept apart, so trying a policy in the sandbox
  never changes how real credits are spent.
  """
  def ai_credit_policy(mode \\ "live") do
    case SystemSettings.get(policy_key(mode)) do
      %{} = policy -> Map.drop(policy, ["value"])
      _ -> %{}
    end
  rescue
    _ -> %{}
  end

  def set_ai_credit_policy(%{} = policy, mode \\ "live") do
    SystemSettings.set(
      policy_key(mode),
      policy,
      "How AI credits are spent and expire, and what refunds, chargebacks and plan changes do to them"
    )
  end

  defp policy_key("test"), do: @ai_credit_policy <> "_test"
  defp policy_key(_live), do: @ai_credit_policy

  @doc "Off when unset or unreadable: plans, checkouts and the pricing page stay hidden."
  def billing_enabled? do
    SystemSettings.get_flag(@billing_enabled, false) == true
  rescue
    _ -> false
  end

  def set_billing_enabled(enabled) when is_boolean(enabled) do
    SystemSettings.set_flag(
      @billing_enabled,
      enabled,
      "Signed-in users may see plans and buy subscriptions and credit packs (sandbox until live is built)"
    )
  end

  @doc """
  Who may start a new purchase in a mode: `closed` (nobody), `staff` (accounts with a billing role)
  or `open`. Real money starts closed, and an unreadable or unknown value is closed in both modes.
  """
  def billing_sales(mode) do
    case SystemSettings.get(sales_key(mode)) do
      nil -> if(mode == "test", do: "open", else: "closed")
      %{"value" => state} when state in @billing_sales_states -> state
      _ -> "closed"
    end
  rescue
    _ -> "closed"
  end

  def billing_sales_states, do: @billing_sales_states

  def set_billing_sales(state, mode) when state in @billing_sales_states do
    SystemSettings.set(
      sales_key(mode),
      %{"value" => state},
      "Who may start a new purchase: closed, staff or open. Renewals, cancellations and webhooks do not depend on it"
    )
  end

  defp sales_key("test"), do: @billing_sales <> "_test"
  defp sales_key(_live), do: @billing_sales

  defp number(key, range, default \\ 0) do
    case SystemSettings.get(key) do
      %{"value" => n} when is_integer(n) -> if n in range, do: n, else: default
      _ -> default
    end
  rescue
    _ -> default
  end
end
