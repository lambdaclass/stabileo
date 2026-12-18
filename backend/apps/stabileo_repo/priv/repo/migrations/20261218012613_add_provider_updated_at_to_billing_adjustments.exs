defmodule StabileoRepo.Repo.Migrations.AddProviderUpdatedAtToBillingAdjustments do
  use Ecto.Migration

  def change do
    alter table(:billing_adjustments) do
      add(:provider_updated_at, :utc_datetime_usec)
      add(:credits_unrecovered_micros, :bigint, null: false, default: 0)
      add(:credits_restored_micros, :bigint, null: false, default: 0)
      add(:restored_at, :utc_datetime_usec)
      add(:restored_by_id, references(:accounts, on_delete: :nilify_all))
      add(:restored_source_id, :string)
      add(:reverses_adjustment_id, references(:billing_adjustments, on_delete: :nilify_all))
      add(:taken_origin, :string)
      add(:taken_starts_at, :utc_datetime_usec)
      add(:taken_expires_at, :utc_datetime_usec)
      add(:taken_lot_id, :binary_id)
      add(:taken_grant_id, :binary_id)
    end
  end
end
