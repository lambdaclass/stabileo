defmodule StabileoRepo.Repo.Migrations.ReplaceAdSpendLineIndex do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  @line [:source, :channel, :campaign, :ad_set, :ad, :day_from, :day_to, :currency]

  def up do
    drop_if_exists index(:ad_spend, @line, name: :ad_spend_line_index, concurrently: true)

    create unique_index(:ad_spend, @line ++ [:ad_external_id],
             concurrently: true,
             name: :ad_spend_identity_index
           )

    create index(:ad_spend, [:source, :campaign_external_id], concurrently: true)
  end

  def down do
    drop_if_exists index(:ad_spend, [:source, :campaign_external_id], concurrently: true)
    drop_if_exists index(:ad_spend, @line, name: :ad_spend_identity_index, concurrently: true)
    create unique_index(:ad_spend, @line, concurrently: true, name: :ad_spend_line_index)
  end
end
