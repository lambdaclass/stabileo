defmodule StabileoRepo.Repo.Migrations.CreatePrivacyRequests do
  use Ecto.Migration

  def change do
    create table(:privacy_requests) do
      add :reference, :string, null: false
      add :kind, :string, null: false
      add :channel, :string, null: false
      add :status, :string, null: false, default: "received"
      add :received_at, :utc_datetime, null: false
      add :due_at, :utc_datetime
      add :ack_due_at, :utc_datetime
      add :account_id, references(:accounts, on_delete: :nilify_all)
      add :account_hash, :string
      add :contact_email, :string
      add :subject_email, :string
      add :locale, :string, size: 8
      add :verification_method, :string
      add :verified_at, :utc_datetime
      add :verification, :map, null: false, default: %{}
      add :restricted_at, :utc_datetime
      add :executed_at, :utc_datetime
      add :closed_at, :utc_datetime
      add :receipt_sent_at, :utc_datetime
      add :receipt_channel, :string
      add :answered_at, :utc_datetime
      add :answer_channel, :string
      add :review_reasons, {:array, :string}, null: false, default: []
      add :review_due_at, :utc_datetime
      add :results, :map, null: false, default: %{}
      add :notes, :text
      add :closing_code, :string
      add :closing_reason, :string
      add :assignee_id, references(:accounts, on_delete: :nilify_all)
      add :identifiers_purged_at, :utc_datetime

      timestamps(type: :utc_datetime)
    end

    create table(:privacy_request_tasks) do
      add :request_id, references(:privacy_requests, on_delete: :delete_all), null: false
      add :system, :string, null: false
      add :action, :string, null: false
      add :status, :string, null: false, default: "pending"
      add :details, :map, null: false, default: %{}
      add :due_at, :utc_datetime
      add :completed_at, :utc_datetime
      add :completed_by_id, references(:accounts, on_delete: :nilify_all)
      add :evidence_kind, :string
      add :note, :text

      timestamps(type: :utc_datetime)
    end

    create table(:privacy_reauth_uses) do
      add :code_hash, :string, null: false
      add :request_id, references(:privacy_requests, on_delete: :nilify_all)
      add :consumed_at, :utc_datetime, null: false

      timestamps(type: :utc_datetime, updated_at: false)
    end

    create table(:erased_accounts) do
      add :account_hash, :string, null: false
      add :erased_at, :utc_datetime, null: false
      add :expires_at, :utc_datetime, null: false

      timestamps(type: :utc_datetime, updated_at: false)
    end
  end
end
