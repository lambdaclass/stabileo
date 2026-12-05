defmodule StabileoRepo.Repo.Migrations.AddAiServiceIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create unique_index(:ai_balances, [:account_id], concurrently: true)

    create index(:ai_requests, [:account_id, :inserted_at], concurrently: true)
    create index(:ai_requests, [:inserted_at], concurrently: true)

    create index(:ai_ledger_entries, [:account_id, :inserted_at], concurrently: true)

    create unique_index(:ai_ledger_entries, [:account_id],
             where: "kind = 'signup_grant'",
             name: :ai_ledger_entries_one_signup_grant_index,
             concurrently: true
           )

    create unique_index(:ai_ledger_entries, [:ai_request_id],
             where: "kind = 'usage'",
             name: :ai_ledger_entries_one_usage_per_request_index,
             concurrently: true
           )

    create unique_index(:ai_ledger_entries, [:source, :external_id, :kind],
             where: "external_id IS NOT NULL",
             name: :ai_ledger_entries_source_external_id_index,
             concurrently: true
           )
  end
end
