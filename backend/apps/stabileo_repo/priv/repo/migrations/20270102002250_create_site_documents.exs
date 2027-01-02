defmodule StabileoRepo.Repo.Migrations.CreateSiteDocuments do
  use Ecto.Migration

  def change do
    create table(:site_documents) do
      add :site_id, references(:sites, on_delete: :delete_all), null: false
      add :party_id, party(), null: false
      add :from_party_id, party(), null: false
      add :to_party_id, party()
      add :account_id, references(:accounts, on_delete: :nilify_all)
      add :kind, :string, null: false
      add :number, :string
      add :title, :string, null: false
      add :state, :string, null: false, default: "draft"
      add :due_on, :date
      add :issued_at, :utc_datetime
      add :revision, :integer, null: false, default: 1

      timestamps(type: :utc_datetime)
    end

    create unique_index(:site_documents, [:id, :site_id])

    alter table(:site_documents) do
      add :answers_id,
          references(:site_documents, with: [site_id: :site_id], on_delete: :delete_all)
    end

    create table(:site_document_shares, primary_key: false) do
      add :site_id, :binary_id, null: false
      add :document_id, document(), null: false, primary_key: true
      add :party_id, party(), null: false, primary_key: true
    end

    create table(:site_document_versions) do
      add :site_id, :binary_id, null: false
      add :document_id, document(), null: false
      add :party_id, party(), null: false
      add :account_id, references(:accounts, on_delete: :nilify_all)
      add :position, :integer, null: false
      add :label, :string
      add :body, :text
      add :dated_on, :date
      add :is_current, :boolean, null: false, default: true
      add :replaced_at, :utc_datetime

      timestamps(type: :utc_datetime)
    end

    create unique_index(:site_document_versions, [:id, :site_id])

    create table(:site_files) do
      add :site_id, references(:sites, on_delete: :delete_all), null: false

      add :version_id,
          references(:site_document_versions, with: [site_id: :site_id], on_delete: :delete_all)

      add :party_id, party(), null: false
      add :account_id, references(:accounts, on_delete: :nilify_all)
      add :name, :string, null: false
      add :format, :string, null: false
      add :bytes, :bigint, null: false
      add :sha256, :binary, null: false
      add :position, :integer
      add :stored_at, :utc_datetime

      timestamps(type: :utc_datetime)
    end
  end

  defp party, do: references(:site_parties, with: [site_id: :site_id], on_delete: :delete_all)
  defp document, do: references(:site_documents, with: [site_id: :site_id], on_delete: :delete_all)
end
