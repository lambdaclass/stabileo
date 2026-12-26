defmodule StabileoRepo.Repo.Migrations.AddBillingIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  @live_statuses "status IN ('active', 'trialing', 'past_due', 'paused')"

  def change do
    create(unique_index(:billing_products, [:key], concurrently: true))
    create(unique_index(:billing_prices, [:product_id, :version], concurrently: true))

    create(
      unique_index(:billing_provider_prices, [:provider, :mode, :external_price_id],
        concurrently: true
      )
    )

    create(
      unique_index(:billing_provider_prices, [:price_id, :provider, :mode], concurrently: true)
    )

    create(unique_index(:billing_customers, [:provider, :mode, :account_id], concurrently: true))
    create(unique_index(:billing_customers, [:provider, :mode, :external_id], concurrently: true))

    create(
      unique_index(:billing_subscriptions, [:provider, :mode, :external_id], concurrently: true)
    )

    create(
      unique_index(:billing_subscriptions, [:account_id, :mode],
        where: @live_statuses,
        name: :billing_subscriptions_one_live_per_account_index,
        concurrently: true
      )
    )

    create(index(:billing_subscriptions, [:mode, :status], concurrently: true))

    create(
      unique_index(:billing_orders, [:provider, :mode, :external_id],
        where: "external_id IS NOT NULL",
        concurrently: true
      )
    )

    create(index(:billing_orders, [:account_id, :inserted_at], concurrently: true))
    create(index(:billing_orders, [:status, :inserted_at], concurrently: true))

    create(
      unique_index(:billing_transactions, [:provider, :mode, :external_id], concurrently: true)
    )

    create(index(:billing_transactions, [:account_id, :inserted_at], concurrently: true))
    create(index(:billing_transactions, [:mode, :billed_at], concurrently: true))
    create(index(:billing_transactions, [:subscription_id], concurrently: true))

    create(
      index(:billing_transactions, [:provider, :mode, :external_subscription_id], concurrently: true)
    )

    create(
      unique_index(:billing_adjustments, [:provider, :mode, :external_id], concurrently: true)
    )

    create(index(:billing_adjustments, [:transaction_id], concurrently: true))

    create(unique_index(:billing_events, [:provider, :mode, :external_id], concurrently: true))
    create(index(:billing_events, [:status, :inserted_at], concurrently: true))

    create(
      unique_index(:billing_issues, [:provider, :mode, :kind, :external_id],
        where: "status = 'open'",
        name: :billing_issues_one_open_index,
        concurrently: true
      )
    )

    create(index(:billing_issues, [:status, :inserted_at], concurrently: true))

    create(unique_index(:billing_simulated_entities, [:kind, :external_id], concurrently: true))

    create(
      index(:billing_simulated_deliveries, [:deliver_after],
        where: "delivered_at IS NULL",
        concurrently: true
      )
    )
  end
end
