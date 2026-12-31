defmodule StabileoRepo.Repo.Migrations.AddBillingReconciliationIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create unique_index(:billing_sync_cursors, [:provider, :mode, :resource], concurrently: true)
  end
end
