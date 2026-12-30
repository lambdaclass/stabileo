defmodule StabileoRepo.Repo.Migrations.CreatePrivacyRegister do
  use Ecto.Migration

  def change do
    create table(:privacy_ledger_entries, primary_key: false) do
      add :seq, :bigint, primary_key: true
      add :line, :text, null: false
      add :published_at, :utc_datetime

      timestamps(type: :utc_datetime, updated_at: false)
    end

    create table(:privacy_register_state, primary_key: false) do
      add :id, :integer, primary_key: true
      add :token, :string
      add :next_token, :string
      add :beats, :bigint, null: false, default: 0
      add :beat_at, :utc_datetime
      add :problem, :string

      timestamps(type: :utc_datetime)
    end

    create constraint(:privacy_register_state, :privacy_register_state_single_row,
             check: "id = 1"
           )
  end
end
