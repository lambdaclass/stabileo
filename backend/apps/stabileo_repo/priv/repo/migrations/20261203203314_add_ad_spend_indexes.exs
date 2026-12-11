defmodule StabileoRepo.Repo.Migrations.AddAdSpendIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create unique_index(
             :ad_spend,
             [:source, :channel, :campaign, :ad_set, :ad, :day_from, :day_to, :currency],
             concurrently: true,
             name: :ad_spend_line_index
           )

    create index(:ad_spend, [:day_from, :day_to], concurrently: true)
    create index(:ad_spend, [:created_by_id], concurrently: true)
  end
end
