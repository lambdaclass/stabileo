defmodule StabileoRepo.Repo.Migrations.DropAiBalancesAccountIndex do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def up do
    drop_if_exists index(:ai_balances, [:account_id], concurrently: true)
  end

  def down do
    execute("DELETE FROM ai_balances WHERE mode = 'test'")
    create_if_not_exists unique_index(:ai_balances, [:account_id], concurrently: true)
  end
end
