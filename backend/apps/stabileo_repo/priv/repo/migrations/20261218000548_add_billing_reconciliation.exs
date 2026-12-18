defmodule StabileoRepo.Repo.Migrations.AddBillingReconciliation do
  use Ecto.Migration

  def change do
    alter table(:billing_transactions) do
      add :external_subscription_id, :string
      add :item_id, :string
    end

    create table(:billing_sync_cursors) do
      add :provider, :string, null: false
      add :mode, :string, null: false
      add :resource, :string, null: false
      add :cursor, :string
      add :watermark, :utc_datetime_usec
      add :complete, :boolean, null: false, default: false
      add :pages, :integer, null: false, default: 0
      add :last_run_at, :utc_datetime_usec
      add :last_error, :text
      add :retry_after, :utc_datetime_usec

      timestamps(type: :utc_datetime_usec)
    end
  end
end
