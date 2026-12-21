defmodule StabileoRepo.Repo.Migrations.CreateBillingRefundRequests do
  use Ecto.Migration

  def change do
    create table(:billing_refund_requests) do
      add(:transaction_id, references(:billing_transactions, on_delete: :delete_all),
        null: false
      )

      add(:admin_id, references(:accounts, on_delete: :nilify_all))
      add(:provider, :string, null: false)
      add(:mode, :string, null: false)
      add(:type, :string, null: false)
      add(:amount, :integer)
      add(:reason, :string, null: false)
      add(:status, :string, null: false, default: "requested")
      add(:adjustment_external_id, :string)
      add(:error, :string)
      add(:sent_at, :utc_datetime_usec)
      add(:settled_at, :utc_datetime_usec)
      add(:settled_by_id, references(:accounts, on_delete: :nilify_all))
      add(:settle_note, :string)

      timestamps(type: :utc_datetime_usec)
    end
  end
end
