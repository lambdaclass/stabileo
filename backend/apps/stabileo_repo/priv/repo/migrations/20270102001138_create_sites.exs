defmodule StabileoRepo.Repo.Migrations.CreateSites do
  use Ecto.Migration

  def change do
    create table(:sites) do
      add :account_id, references(:accounts, on_delete: :delete_all), null: false
      add :project_id, references(:projects, on_delete: :nilify_all)
      add :name, :string, null: false
      add :address, :string
      add :country, :string
      add :revision, :integer, null: false, default: 1
      add :is_active, :boolean, null: false, default: true

      timestamps(type: :utc_datetime)
    end

    create table(:site_parties) do
      add :site_id, references(:sites, on_delete: :delete_all), null: false
      add :name, :string, null: false
      add :role, :string, null: false
      add :is_active, :boolean, null: false, default: true

      timestamps(type: :utc_datetime)
    end

    create unique_index(:site_parties, [:id, :site_id])

    create table(:site_members) do
      add :site_id, references(:sites, on_delete: :delete_all), null: false

      add :party_id,
          references(:site_parties, with: [site_id: :site_id], on_delete: :delete_all),
          null: false

      add :account_id, references(:accounts, on_delete: :delete_all), null: false
      add :access, :string, null: false
      add :is_active, :boolean, null: false, default: true

      timestamps(type: :utc_datetime)
    end

    create table(:site_invitations) do
      add :site_id, references(:sites, on_delete: :delete_all), null: false

      add :party_id,
          references(:site_parties, with: [site_id: :site_id], on_delete: :delete_all),
          null: false

      add :invited_by_id, references(:accounts, on_delete: :nilify_all)
      add :access, :string, null: false
      add :email_hash, :binary, null: false
      add :email_hint, :string, null: false
      add :token_hash, :binary, null: false
      add :expires_at, :utc_datetime, null: false
      add :accepted_at, :utc_datetime
      add :is_active, :boolean, null: false, default: true

      timestamps(type: :utc_datetime)
    end

    create table(:site_events) do
      add :site_id, references(:sites, on_delete: :delete_all), null: false
      add :position, :bigserial, null: false
      add :account_id, references(:accounts, on_delete: :nilify_all)
      add :party_id, references(:site_parties, on_delete: :nilify_all)
      add :action, :string, null: false
      add :subject_id, :binary_id
      add :details, :map, null: false, default: %{}

      timestamps(type: :utc_datetime, updated_at: false)
    end
  end
end
