defmodule StabileoRepo.Repo.Migrations.AddInstitutionsAndAccountAnnotationsIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create unique_index(:institution_domains, [:domain], concurrently: true)
    create index(:institution_domains, [:institution_id], concurrently: true)
    create index(:institutions, [:created_by_id], concurrently: true)
    create unique_index(:account_annotations, [:account_id], concurrently: true)
    create index(:account_annotations, [:institution_id], concurrently: true)
    create index(:account_annotations, [:updated_by_id], concurrently: true)
  end
end
