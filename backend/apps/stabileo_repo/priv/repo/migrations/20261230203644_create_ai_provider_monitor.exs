defmodule StabileoRepo.Repo.Migrations.CreateAiProviderMonitor do
  use Ecto.Migration

  def change do
    create table(:ai_provider_monitors) do
      add :environment, :string, null: false
      add :next_sample_at, :utc_datetime, null: false
      add :last_attempt_at, :utc_datetime
      add :last_ok_at, :utc_datetime
      add :failures, :integer, null: false, default: 0
      add :failure, :string
      add :fingerprint, :string
      add :rotated_at, :utc_datetime
      add :balance_failure, :string
      add :snapshot, :map

      timestamps(type: :utc_datetime)
    end

    create table(:ai_provider_readings) do
      add :environment, :string, null: false
      add :taken_at, :utc_datetime, null: false
      add :fingerprint, :string, null: false
      add :limit_micros, :bigint
      add :remaining_micros, :bigint
      add :reset, :string
      add :effective_scope, :string
      add :effective_limit_micros, :bigint
      add :effective_remaining_micros, :bigint
      add :effective_reset, :string
      add :effective_resets_at, :utc_datetime
      add :expires_at, :utc_datetime
      add :spent_day_micros, :bigint, null: false
      add :spent_week_micros, :bigint, null: false
      add :spent_month_micros, :bigint, null: false
      add :spent_total_micros, :bigint, null: false
      add :byok_in_limit, :boolean, null: false, default: false
      add :byok_month_micros, :bigint, null: false, default: 0
      add :byok_total_micros, :bigint, null: false, default: 0
      add :balance_micros, :bigint
      add :account_spent_micros, :bigint

      timestamps(type: :utc_datetime, updated_at: false)
    end

    create table(:ai_provider_alerts) do
      add :environment, :string, null: false
      add :kind, :string, null: false
      add :level, :integer, null: false, default: 0
      add :severity, :string, null: false
      add :status, :string, null: false, default: "open"
      add :details, :map, null: false, default: %{}
      add :opened_at, :utc_datetime, null: false
      add :seen_at, :utc_datetime, null: false
      add :resolved_at, :utc_datetime
      add :acknowledged_at, :utc_datetime
      add :acknowledged_by_id, references(:accounts, on_delete: :nilify_all)
      add :delivery, :string, null: false, default: "pending"
      add :notified_at, :utc_datetime
      add :escalated_at, :utc_datetime

      timestamps(type: :utc_datetime)
    end
  end
end
