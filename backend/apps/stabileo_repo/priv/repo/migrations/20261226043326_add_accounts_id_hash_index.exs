defmodule StabileoRepo.Repo.Migrations.AddAccountsIdHashIndex do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create index(:accounts, ["encode(sha256(id::text::bytea), 'hex')"],
             name: :accounts_id_hash_index,
             concurrently: true
           )
  end
end
