defmodule StabileoRepo.Repo.Migrations.AddAiPaymentsIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create index(:ai_payments, [:account_id, :inserted_at], concurrently: true)
    create index(:ai_payments, [:status, :inserted_at], concurrently: true)

    create unique_index(:ai_payments, [:source, :external_id],
             where: "external_id IS NOT NULL",
             concurrently: true
           )

    create index(:ai_payments, [:source, :external_payment_id], concurrently: true)
  end
end
