defmodule StabileoRepo.Repo.Migrations.AddClickIdsToSignupSources do
  use Ecto.Migration

  def change do
    alter table(:signup_sources) do
      add :ttclid, :string
      add :twclid, :string
    end
  end
end
