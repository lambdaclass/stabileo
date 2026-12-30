defmodule StabileoRepo.Repo.Migrations.CreateAiLimitChanges do
  use Ecto.Migration

  def change do
    create table(:ai_limit_changes) do
      add :environment, :string, null: false
      add :origin, :string, null: false
      add :admin_id, references(:accounts, on_delete: :nilify_all)
      add :status, :string, null: false, default: "pending"
      add :failure, :string
      add :previous_micros, :bigint
      add :requested_micros, :bigint, null: false
      add :found_micros, :bigint
      add :reset, :string
      add :period_on, :date
      add :requested_at, :utc_datetime, null: false
      add :sent_at, :utc_datetime
      add :settled_at, :utc_datetime

      timestamps(type: :utc_datetime)
    end
  end
end
