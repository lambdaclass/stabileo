defmodule StabileoRepo.Repo.Migrations.AddAutoresearchRunsIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create(index(:autoresearch_runs, [:status, :inserted_at], concurrently: true))
    create(index(:autoresearch_runs, [:inserted_at], concurrently: true))
    create(index(:autoresearch_runs, [:requested_by_id], concurrently: true))
  end
end
