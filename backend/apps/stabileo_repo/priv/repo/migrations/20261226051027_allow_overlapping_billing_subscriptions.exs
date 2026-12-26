defmodule StabileoRepo.Repo.Migrations.AllowOverlappingBillingSubscriptions do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  @live_statuses "status IN ('active', 'trialing', 'past_due', 'paused')"

  def up do
    create_if_not_exists(index(:billing_subscriptions, [:account_id, :mode], concurrently: true))

    drop_if_exists(
      index(:billing_subscriptions, [:account_id, :mode],
        name: :billing_subscriptions_one_live_per_account_index,
        concurrently: true
      )
    )
  end

  def down do
    create_if_not_exists(
      unique_index(:billing_subscriptions, [:account_id, :mode],
        where: @live_statuses,
        name: :billing_subscriptions_one_live_per_account_index,
        concurrently: true
      )
    )

    drop_if_exists(index(:billing_subscriptions, [:account_id, :mode], concurrently: true))
  end
end
