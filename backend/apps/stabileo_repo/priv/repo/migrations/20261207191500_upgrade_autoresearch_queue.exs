defmodule StabileoRepo.Repo.Migrations.UpgradeAutoresearchQueue do
  use Ecto.Migration

  def change do
    alter table(:autoresearch_runs) do
      add(:priority, :integer, null: false, default: 0)
      add(:max_retries, :integer, null: false, default: 0)
      add(:retry_count, :integer, null: false, default: 0)
      add(:workers, :integer, null: false, default: 1)
      add(:notes, :text, null: false, default: "")
      add(:proof_code, :text)
      add(:axioms, {:array, :string}, null: false, default: [])
      add(:last_heartbeat_at, :utc_datetime)
    end
  end
end
