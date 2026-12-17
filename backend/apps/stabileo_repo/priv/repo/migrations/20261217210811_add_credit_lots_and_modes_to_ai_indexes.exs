defmodule StabileoRepo.Repo.Migrations.AddCreditLotsAndModesToAiIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create(unique_index(:ai_balances, [:account_id, :mode], concurrently: true))
    drop_if_exists(index(:ai_balances, [:account_id], concurrently: true))

    create(index(:ai_ledger_entries, [:account_id, :mode, :inserted_at], concurrently: true))
    create(index(:ai_ledger_entries, [:mode, :kind, :inserted_at], concurrently: true))

    create(
      index(:ai_credit_lots, [:account_id, :mode],
        where: "remaining_micros > 0",
        name: :ai_credit_lots_open_index,
        concurrently: true
      )
    )

    create(
      index(:ai_credit_lots, [:expires_at],
        where: "remaining_micros > 0 AND expires_at IS NOT NULL",
        name: :ai_credit_lots_due_index,
        concurrently: true
      )
    )

    create(
      unique_index(:ai_credit_lots, [:mode, :source_type, :source_id],
        where: "source_type IS NOT NULL",
        name: :ai_credit_lots_one_per_source_index,
        concurrently: true
      )
    )

    create(index(:ai_credit_lots, [:account_id, :inserted_at], concurrently: true))
    create(index(:ai_credit_allocations, [:ledger_entry_id], concurrently: true))
    create(index(:ai_credit_allocations, [:lot_id], concurrently: true))

    create(index(:ai_requests, [:operation, :inserted_at], concurrently: true))
    create(index(:ai_requests, [:work_session_id], concurrently: true))
  end
end
