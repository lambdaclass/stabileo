defmodule StabileoRepo.Repo.Migrations.CreateAiPayments do
  use Ecto.Migration

  def change do
    create table(:ai_payments) do
      add :account_id, references(:accounts, on_delete: :delete_all), null: false
      add :source, :string, null: false
      add :external_id, :string
      add :external_payment_id, :string
      add :amount_cents, :integer, null: false
      add :currency, :string, null: false, default: "usd"
      add :status, :string, null: false, default: "pending"
      add :refunded_cents, :integer, null: false, default: 0
      add :paid_at, :utc_datetime

      timestamps(type: :utc_datetime)
    end
  end
end
