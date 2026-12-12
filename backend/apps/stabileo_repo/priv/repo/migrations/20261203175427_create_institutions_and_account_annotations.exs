defmodule StabileoRepo.Repo.Migrations.CreateInstitutionsAndAccountAnnotations do
  use Ecto.Migration

  def change do
    create table(:institutions) do
      add :name, :string, null: false
      add :kind, :string, null: false, default: "other"
      add :country, :string
      add :city, :string
      add :engineering, :boolean, null: false, default: false
      add :website, :string
      add :notes, :string, size: 2000
      add :is_active, :boolean, null: false, default: true
      add :created_by_id, references(:accounts, on_delete: :nilify_all)

      timestamps(type: :utc_datetime)
    end

    create table(:institution_domains) do
      add :institution_id, references(:institutions, on_delete: :delete_all), null: false
      add :domain, :string, null: false

      timestamps(type: :utc_datetime)
    end

    create table(:account_annotations) do
      add :account_id, references(:accounts, on_delete: :delete_all), null: false
      add :name, :string
      add :company, :string
      add :job_title, :string
      add :country, :string
      add :institution_id, references(:institutions, on_delete: :nilify_all)
      add :notes, :string, size: 2000
      add :updated_by_id, references(:accounts, on_delete: :nilify_all)

      timestamps(type: :utc_datetime)
    end
  end
end
