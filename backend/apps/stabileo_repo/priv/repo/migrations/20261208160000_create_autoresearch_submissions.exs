defmodule StabileoRepo.Repo.Migrations.CreateAutoresearchSubmissions do
  use Ecto.Migration

  def change do
    create table(:autoresearch_submissions) do
      add(:category, :string, null: false, default: "code_clause")
      add(:target, :string, null: false)
      add(:inputs, :text, null: false, default: "")
      add(:expected_vs_actual, :text, null: false, default: "")
      add(:contact_email, :string, null: false, default: "")
      add(:locale, :string, null: false, default: "en")
      add(:status, :string, null: false, default: "pending")
      add(:admin_notes, :text, null: false, default: "")
      add(:client_ip_hash, :string, null: false, default: "")
      add(:linked_run_id, references(:autoresearch_runs, on_delete: :nilify_all))
      add(:reviewed_by_id, references(:accounts, on_delete: :nilify_all))
      add(:reviewed_at, :utc_datetime)

      timestamps(type: :utc_datetime)
    end
  end
end
