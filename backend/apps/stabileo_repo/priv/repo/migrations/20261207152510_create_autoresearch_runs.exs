defmodule StabileoRepo.Repo.Migrations.CreateAutoresearchRuns do
  use Ecto.Migration

  def change do
    create table(:autoresearch_runs) do
      add(:status, :string, null: false, default: "queued")
      add(:preset, :string, null: false)
      add(:provider, :string, null: false)
      add(:problem, :string, null: false)
      add(:model_override, :string, null: false, default: "")
      add(:base_url_override, :text, null: false, default: "")
      add(:dry_run, :boolean, null: false, default: false)
      add(:rounds, :integer, null: false, default: 3)
      add(:samples_per_round, :integer, null: false, default: 2)
      add(:max_usd_per_run, :decimal, precision: 12, scale: 4, null: false, default: 2.0)
      add(:max_usd_per_day, :decimal, precision: 12, scale: 4, null: false, default: 5.0)
      add(:max_gpu_minutes_per_day, :integer, null: false, default: 120)
      add(:max_attempts_per_problem, :integer, null: false, default: 16)
      add(:lean_timeout_s, :integer, null: false, default: 120)
      add(:forward_hf_token, :boolean, null: false, default: false)
      add(:usd_spent, :decimal, precision: 12, scale: 6, null: false, default: 0.0)
      add(:gpu_minutes, :float, null: false, default: 0.0)
      add(:prompt_tokens, :bigint, null: false, default: 0)
      add(:completion_tokens, :bigint, null: false, default: 0)
      add(:attempts, :integer, null: false, default: 0)
      add(:proved, :boolean, null: false, default: false)
      add(:stop_reason, :string)
      add(:output_file, :text)
      add(:error_message, :text)
      add(:worker_id, :string)
      add(:lease_token, :string)
      add(:requested_by_id, references(:accounts, on_delete: :nilify_all))
      add(:started_at, :utc_datetime)
      add(:finished_at, :utc_datetime)

      timestamps(type: :utc_datetime)
    end
  end
end
