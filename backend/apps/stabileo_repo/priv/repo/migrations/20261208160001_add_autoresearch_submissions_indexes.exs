defmodule StabileoRepo.Repo.Migrations.AddAutoresearchSubmissionsIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create(index(:autoresearch_submissions, [:status, :inserted_at], concurrently: true))
    create(index(:autoresearch_submissions, [:inserted_at], concurrently: true))
    create(index(:autoresearch_submissions, [:linked_run_id], concurrently: true))
  end
end
