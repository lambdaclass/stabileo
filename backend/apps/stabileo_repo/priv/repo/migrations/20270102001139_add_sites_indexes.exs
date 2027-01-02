defmodule StabileoRepo.Repo.Migrations.AddSitesIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create index(:sites, [:account_id], concurrently: true)
    create index(:sites, [:project_id], concurrently: true)

    create index(:site_parties, [:site_id], concurrently: true)

    create unique_index(:site_members, [:site_id, :account_id],
             where: "is_active",
             concurrently: true
           )

    create index(:site_members, [:account_id], where: "is_active", concurrently: true)
    create index(:site_members, [:party_id], concurrently: true)

    create unique_index(:site_invitations, [:token_hash], concurrently: true)

    create unique_index(:site_invitations, [:site_id, :email_hash],
             where: "is_active AND accepted_at IS NULL",
             name: :site_invitations_pending_index,
             concurrently: true
           )

    create index(:site_invitations, [:party_id], concurrently: true)
    create index(:site_invitations, [:invited_by_id], concurrently: true)

    create index(:site_events, [:site_id, :position], concurrently: true)
    create index(:site_events, [:account_id], concurrently: true)
    create index(:site_events, [:party_id], concurrently: true)
  end
end
