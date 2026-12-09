defmodule StabileoRepo.Repo.Migrations.CreateAiService do
  use Ecto.Migration

  def change do
    create table(:ai_balances) do
      add :account_id, references(:accounts, on_delete: :delete_all), null: false
      add :balance_micros, :bigint, null: false, default: 0

      timestamps(type: :utc_datetime)
    end

    create table(:ai_requests) do
      add :account_id, references(:accounts, on_delete: :delete_all), null: false
      add :provider, :string, null: false
      add :model, :string, null: false
      add :status, :string, null: false, default: "started"
      add :input_tokens, :bigint, null: false, default: 0
      add :cached_input_tokens, :bigint, null: false, default: 0
      add :cache_write_tokens, :bigint, null: false, default: 0
      add :output_tokens, :bigint, null: false, default: 0
      add :provider_cost_micros, :bigint, null: false, default: 0
      add :charged_micros, :bigint, null: false, default: 0
      add :provider_request_id, :string
      add :duration_ms, :integer
      add :finished_at, :utc_datetime

      timestamps(type: :utc_datetime)
    end

    create table(:ai_ledger_entries) do
      add :account_id, references(:accounts, on_delete: :delete_all), null: false
      add :kind, :string, null: false
      add :amount_micros, :bigint, null: false
      add :balance_after_micros, :bigint, null: false
      add :ai_request_id, references(:ai_requests, on_delete: :nilify_all)
      add :admin_id, references(:accounts, on_delete: :nilify_all)
      add :note, :text
      add :source, :string
      add :external_id, :string

      timestamps(type: :utc_datetime_usec, updated_at: false)
    end
  end
end
