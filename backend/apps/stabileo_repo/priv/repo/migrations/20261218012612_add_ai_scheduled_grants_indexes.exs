defmodule StabileoRepo.Repo.Migrations.AddAiScheduledGrantsIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create(
      unique_index(:ai_scheduled_grants, [:mode, :lot_source_type, :lot_source_id], concurrently: true)
    )

    create(index(:ai_scheduled_grants, [:status, :starts_at], concurrently: true))
    create(index(:ai_scheduled_grants, [:account_id, :mode], concurrently: true))
    create(index(:ai_scheduled_grants, [:mode, :source, :external_id], concurrently: true))
  end
end
