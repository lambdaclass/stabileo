defmodule StabileoRepo.Repo.Migrations.AddAiScheduledGrants do
  use Ecto.Migration

  def change do
    create table(:ai_scheduled_grants) do
      add(:account_id, references(:accounts, on_delete: :delete_all), null: false)
      add(:mode, :string, null: false)
      add(:kind, :string, null: false)
      add(:amount_micros, :bigint, null: false)
      add(:starts_at, :utc_datetime_usec, null: false)
      add(:status, :string, null: false, default: "scheduled")
      add(:lot_origin, :string, null: false)
      add(:lot_expires_at, :utc_datetime_usec)
      add(:lot_source_type, :string, null: false)
      add(:lot_source_id, :string, null: false)
      add(:source, :string)
      add(:external_id, :string)
      add(:note, :string)
      add(:ledger_entry_id, references(:ai_ledger_entries, on_delete: :nilify_all))
      add(:closed_at, :utc_datetime_usec)
      add(:close_reason, :string)

      timestamps(type: :utc_datetime_usec)
    end

    create table(:ai_credit_holds) do
      add(:account_id, references(:accounts, on_delete: :delete_all), null: false)
      add(:mode, :string, null: false)
      add(:operation, :string, null: false)
      add(:idempotency_key, :string, null: false)
      add(:reserved_micros, :bigint, null: false)
      add(:consumed_micros, :bigint, null: false, default: 0)
      add(:status, :string, null: false, default: "open")
      add(:expires_at, :utc_datetime_usec, null: false)
      add(:closed_at, :utc_datetime_usec)

      timestamps(type: :utc_datetime_usec)
    end

    create table(:ai_spend_limits) do
      add(:account_id, references(:accounts, on_delete: :delete_all), null: false)
      add(:mode, :string, null: false)
      add(:monthly_cap_micros, :bigint)
      add(:per_operation_cap_micros, :bigint)
      add(:confirm_above_micros, :bigint)

      timestamps(type: :utc_datetime_usec)
    end
  end
end
