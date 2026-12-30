defmodule StabileoRepo.Repo.Migrations.AddAuthenticatedAtToSessions do
  use Ecto.Migration

  def change do
    alter table(:sessions) do
      add :authenticated_at, :utc_datetime
    end
  end
end
