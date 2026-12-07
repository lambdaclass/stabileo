defmodule StabileoRepo.Repo.Migrations.AddAutoresearchQueueIndex do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create(
      index(:autoresearch_runs, ["status ASC", "priority DESC", "inserted_at ASC"],
        name: :autoresearch_runs_status_priority_inserted_at_index,
        concurrently: true
      )
    )
  end
end
