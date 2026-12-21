defmodule StabileoRepo.Repo.Migrations.AddBillingRefundRequestsIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create(
      unique_index(:billing_refund_requests, [:transaction_id],
        where: "status IN ('requested', 'uncertain')",
        name: :billing_refund_requests_one_open_index,
        concurrently: true
      )
    )

    create(index(:billing_refund_requests, [:transaction_id, :inserted_at], concurrently: true))
    create(index(:billing_refund_requests, [:mode, :status], concurrently: true))
  end
end
