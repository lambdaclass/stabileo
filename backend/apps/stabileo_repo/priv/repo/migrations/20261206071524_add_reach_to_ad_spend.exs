defmodule StabileoRepo.Repo.Migrations.AddReachToAdSpend do
  use Ecto.Migration

  def change do
    alter table(:ad_spend) do
      add :impressions, :bigint
      add :clicks, :bigint
    end
  end
end
