defmodule StabileoRepo.Repo.Migrations.CreateBilling do
  use Ecto.Migration

  def change do
    create table(:billing_products) do
      add(:key, :string, null: false)
      add(:kind, :string, null: false)
      add(:name, :string, null: false)
      add(:description, :text)
      add(:entitlements, :map, null: false, default: %{})
      add(:position, :integer, null: false, default: 0)
      add(:is_active, :boolean, null: false, default: true)

      timestamps(type: :utc_datetime)
    end

    create table(:billing_prices) do
      add(:product_id, references(:billing_products, on_delete: :delete_all), null: false)
      add(:version, :integer, null: false)
      add(:currency, :string, null: false)
      add(:unit_amount, :bigint, null: false)
      add(:interval, :string)
      add(:interval_count, :integer, null: false, default: 1)
      add(:credits, :bigint, null: false, default: 0)
      add(:credit_expiry, :string, null: false)
      add(:region, :string)
      add(:is_active, :boolean, null: false, default: true)
      add(:note, :text)

      timestamps(type: :utc_datetime)
    end

    create table(:billing_provider_prices) do
      add(:price_id, references(:billing_prices, on_delete: :delete_all), null: false)
      add(:provider, :string, null: false)
      add(:mode, :string, null: false)
      add(:external_product_id, :string)
      add(:external_price_id, :string, null: false)

      timestamps(type: :utc_datetime)
    end

    create table(:billing_customers) do
      add(:account_id, references(:accounts, on_delete: :delete_all), null: false)
      add(:provider, :string, null: false)
      add(:mode, :string, null: false)
      add(:external_id, :string, null: false)
      add(:email, :string)

      timestamps(type: :utc_datetime)
    end

    create table(:billing_subscriptions) do
      add(:account_id, references(:accounts, on_delete: :delete_all), null: false)
      add(:provider, :string, null: false)
      add(:mode, :string, null: false)
      add(:external_id, :string, null: false)
      add(:price_id, references(:billing_prices, on_delete: :nilify_all))
      add(:external_price_id, :string)
      add(:status, :string, null: false)
      add(:current_period_start, :utc_datetime)
      add(:current_period_end, :utc_datetime)
      add(:cancel_at_period_end, :boolean, null: false, default: false)
      add(:scheduled_change, :map)
      add(:started_at, :utc_datetime)
      add(:canceled_at, :utc_datetime)
      add(:provider_updated_at, :utc_datetime_usec)

      timestamps(type: :utc_datetime)
    end

    create table(:billing_orders) do
      add(:account_id, references(:accounts, on_delete: :delete_all), null: false)
      add(:provider, :string, null: false)
      add(:mode, :string, null: false)
      add(:kind, :string, null: false)
      add(:price_id, references(:billing_prices, on_delete: :nilify_all))
      add(:subscription_id, references(:billing_subscriptions, on_delete: :nilify_all))
      add(:status, :string, null: false, default: "open")
      add(:external_id, :string)
      add(:checkout_url, :text)
      add(:completed_at, :utc_datetime)
      add(:expires_at, :utc_datetime)

      timestamps(type: :utc_datetime)
    end

    create table(:billing_transactions) do
      add(:account_id, references(:accounts, on_delete: :nilify_all))
      add(:provider, :string, null: false)
      add(:mode, :string, null: false)
      add(:external_id, :string, null: false)
      add(:order_id, references(:billing_orders, on_delete: :nilify_all))
      add(:subscription_id, references(:billing_subscriptions, on_delete: :nilify_all))
      add(:external_subscription_id, :string)
      add(:price_id, references(:billing_prices, on_delete: :nilify_all))
      add(:item_id, :string)
      add(:kind, :string, null: false)
      add(:status, :string, null: false)
      add(:origin, :string)
      add(:currency, :string)
      add(:subtotal, :bigint, null: false, default: 0)
      add(:discount, :bigint, null: false, default: 0)
      add(:tax, :bigint, null: false, default: 0)
      add(:total, :bigint, null: false, default: 0)
      add(:fee, :bigint)
      add(:earnings, :bigint)
      add(:payout_currency, :string)
      add(:payout_total, :bigint)
      add(:payout_fee, :bigint)
      add(:payout_earnings, :bigint)
      add(:refunded_amount, :bigint, null: false, default: 0)
      add(:country, :string)
      add(:invoice_number, :string)
      add(:period_start, :utc_datetime)
      add(:period_end, :utc_datetime)
      add(:billed_at, :utc_datetime)
      add(:credits_granted_micros, :bigint, null: false, default: 0)
      add(:credits_reversed_micros, :bigint, null: false, default: 0)
      add(:lot_id, references(:ai_credit_lots, on_delete: :nilify_all))
      add(:provider_updated_at, :utc_datetime_usec)

      timestamps(type: :utc_datetime)
    end

    create table(:billing_adjustments) do
      add(:transaction_id, references(:billing_transactions, on_delete: :delete_all), null: false)
      add(:account_id, references(:accounts, on_delete: :nilify_all))
      add(:provider, :string, null: false)
      add(:mode, :string, null: false)
      add(:external_id, :string, null: false)
      add(:action, :string, null: false)
      add(:type, :string, null: false)
      add(:status, :string, null: false)
      add(:currency, :string)
      add(:amount, :bigint, null: false, default: 0)
      add(:tax, :bigint, null: false, default: 0)
      add(:reason, :text)
      add(:credits_reversed_micros, :bigint, null: false, default: 0)
      add(:applied_at, :utc_datetime)
      add(:requested_by_id, references(:accounts, on_delete: :nilify_all))

      timestamps(type: :utc_datetime)
    end

    create table(:billing_events) do
      add(:provider, :string, null: false)
      add(:mode, :string, null: false)
      add(:external_id, :string, null: false)
      add(:event_type, :string, null: false)
      add(:occurred_at, :utc_datetime_usec)
      add(:payload, :map, null: false)
      add(:status, :string, null: false, default: "received")
      add(:attempts, :integer, null: false, default: 0)
      add(:last_error, :text)
      add(:processed_at, :utc_datetime_usec)
      add(:deliveries, :integer, null: false, default: 1)

      timestamps(type: :utc_datetime_usec)
    end

    create table(:billing_issues) do
      add(:provider, :string, null: false)
      add(:mode, :string, null: false)
      add(:kind, :string, null: false)
      add(:entity_type, :string, null: false)
      add(:external_id, :string, null: false)
      add(:account_id, references(:accounts, on_delete: :nilify_all))
      add(:details, :map, null: false, default: %{})
      add(:status, :string, null: false, default: "open")
      add(:resolved_by_id, references(:accounts, on_delete: :nilify_all))
      add(:resolution_note, :text)
      add(:resolved_at, :utc_datetime)

      timestamps(type: :utc_datetime)
    end

    create table(:billing_simulated_entities) do
      add(:kind, :string, null: false)
      add(:external_id, :string, null: false)
      add(:data, :map, null: false)

      timestamps(type: :utc_datetime_usec)
    end

    create table(:billing_simulated_deliveries) do
      add(:raw_body, :text, null: false)
      add(:event_id, :string, null: false)
      add(:deliver_after, :utc_datetime_usec, null: false)
      add(:delivered_at, :utc_datetime_usec)

      timestamps(type: :utc_datetime_usec, updated_at: false)
    end
  end
end
