defmodule StabileoRepo.Repo.Migrations.AddSiteDocumentsIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create index(:site_documents, [:site_id, :kind], concurrently: true)
    create index(:site_documents, [:party_id], concurrently: true)
    create index(:site_documents, [:from_party_id], concurrently: true)
    create index(:site_documents, [:to_party_id], concurrently: true)
    create index(:site_documents, [:answers_id], concurrently: true)
    create index(:site_documents, [:account_id], concurrently: true)

    create unique_index(:site_documents, [:site_id, :kind, :from_party_id, "lower(number)"],
             where: "number IS NOT NULL AND state NOT IN ('draft', 'void')",
             name: :site_documents_number_index,
             concurrently: true
           )

    create index(:site_document_shares, [:party_id], concurrently: true)

    create unique_index(:site_document_versions, [:document_id, :position], concurrently: true)

    create unique_index(:site_document_versions, [:document_id],
             where: "is_current",
             name: :site_document_versions_current_index,
             concurrently: true
           )

    create index(:site_document_versions, [:party_id], concurrently: true)
    create index(:site_document_versions, [:account_id], concurrently: true)

    create index(:site_files, [:site_id], concurrently: true)
    create index(:site_files, [:version_id], concurrently: true)
    create index(:site_files, [:party_id], concurrently: true)
    create index(:site_files, [:account_id], concurrently: true)
  end
end
