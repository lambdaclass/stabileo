defmodule StabileoRepo.Repo.Migrations.AddAccountsLastActiveAtIndex do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create(index(:accounts, [:last_active_at], concurrently: true))
  end
end
