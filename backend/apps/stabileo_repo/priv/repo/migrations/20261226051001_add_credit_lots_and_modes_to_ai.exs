defmodule StabileoRepo.Repo.Migrations.AddCreditLotsAndModesToAi do
  use Ecto.Migration

  def change do
    alter table(:ai_balances) do
      add(:mode, :string, null: false, default: "live")
    end

    alter table(:ai_ledger_entries) do
      add(:mode, :string, null: false, default: "live")
    end

    alter table(:ai_requests) do
      add(:operation, :string)
      add(:work_session_id, :string)
      add(:attempt, :integer, null: false, default: 0)
    end

    create table(:ai_credit_lots) do
      add(:account_id, references(:accounts, on_delete: :delete_all), null: false)
      add(:mode, :string, null: false, default: "live")
      add(:origin, :string, null: false)
      add(:granted_micros, :bigint, null: false)
      add(:remaining_micros, :bigint, null: false)
      add(:expires_at, :utc_datetime_usec)
      add(:source_type, :string)
      add(:source_id, :string)
      add(:ledger_entry_id, references(:ai_ledger_entries, on_delete: :nilify_all))

      timestamps(type: :utc_datetime_usec)
    end

    create table(:ai_credit_allocations) do
      add(:account_id, references(:accounts, on_delete: :delete_all), null: false)
      add(:ledger_entry_id, references(:ai_ledger_entries, on_delete: :delete_all), null: false)
      add(:lot_id, references(:ai_credit_lots, on_delete: :delete_all), null: false)
      add(:amount_micros, :bigint, null: false)

      timestamps(type: :utc_datetime_usec, updated_at: false)
    end
  end
end
