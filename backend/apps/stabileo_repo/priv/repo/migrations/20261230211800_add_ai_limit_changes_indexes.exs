defmodule StabileoRepo.Repo.Migrations.AddAiLimitChangesIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create unique_index(:ai_limit_changes, [:environment],
             where: "status in ('pending', 'uncertain')",
             name: :ai_limit_changes_open_index,
             concurrently: true
           )

    create index(:ai_limit_changes, [:environment, :requested_at], concurrently: true)
    create index(:ai_limit_changes, [:admin_id], concurrently: true)
  end
end
