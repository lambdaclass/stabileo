defmodule StabileoRepo.Repo.Migrations.AddAdSpendExternalIds do
  use Ecto.Migration

  def change do
    alter table(:ad_spend) do
      add :campaign_external_id, :string, null: false, default: ""
      add :ad_set_external_id, :string, null: false, default: ""
      add :ad_external_id, :string, null: false, default: ""
    end
  end
end
