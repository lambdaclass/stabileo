defmodule StabileoRepo.Repo.Migrations.AddPrivacyRequestsIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create(unique_index(:privacy_requests, [:reference], concurrently: true))

    create(
      unique_index(:privacy_requests, [:account_id],
        name: :privacy_requests_one_open_erasure_index,
        where:
          "kind = 'erasure' AND account_id IS NOT NULL AND status IN ('received', 'verified', 'restricted', 'needs_review', 'executed')",
        concurrently: true
      )
    )

    create(index(:privacy_requests, [:status, :due_at], concurrently: true))
    create(index(:privacy_requests, [:received_at], concurrently: true))
    create(index(:privacy_requests, [:assignee_id], concurrently: true))
    create(index(:privacy_requests, [:closed_at], concurrently: true))
    create(index(:privacy_requests, [:account_hash], concurrently: true))
    create(unique_index(:privacy_reauth_uses, [:code_hash], concurrently: true))
    create(index(:privacy_reauth_uses, [:request_id], concurrently: true))

    create(
      unique_index(:privacy_request_tasks, [:request_id, :system, :action], concurrently: true)
    )

    create(index(:privacy_request_tasks, [:completed_by_id], concurrently: true))
    create(unique_index(:erased_accounts, [:account_hash], concurrently: true))
    create(index(:erased_accounts, [:expires_at], concurrently: true))
  end
end
