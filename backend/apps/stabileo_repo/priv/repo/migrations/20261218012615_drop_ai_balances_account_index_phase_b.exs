defmodule StabileoRepo.Repo.Migrations.DropAiBalancesAccountIndexPhaseB do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def up do
    drop_if_exists index(:ai_balances, [:account_id], concurrently: true)
  end

  def down do
    execute("DELETE FROM ai_scheduled_grants WHERE mode = 'test'")
    execute("DELETE FROM ai_credit_holds WHERE mode = 'test'")
    execute("DELETE FROM ai_spend_limits WHERE mode = 'test'")
    execute("DELETE FROM ai_credit_allocations WHERE lot_id IN (SELECT id FROM ai_credit_lots WHERE mode = 'test')")
    execute("DELETE FROM ai_credit_lots WHERE mode = 'test'")
    execute("DELETE FROM ai_ledger_entries WHERE mode = 'test'")
    execute("DELETE FROM ai_balances WHERE mode = 'test'")
    create_if_not_exists unique_index(:ai_balances, [:account_id], concurrently: true)
  end
end
