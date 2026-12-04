defmodule StabileoRepo.Repo.Migrations.CreateAdSpend do
  use Ecto.Migration

  def change do
    create table(:ad_spend) do
      add :source, :string, null: false
      add :channel, :string, null: false
      add :campaign, :string, null: false
      add :ad_set, :string, null: false, default: ""
      add :ad, :string, null: false, default: ""
      add :day_from, :date, null: false
      add :day_to, :date, null: false
      add :amount, :decimal, precision: 14, scale: 2, null: false
      add :currency, :string, size: 3, null: false
      add :created_by_id, references(:accounts, on_delete: :nilify_all)

      timestamps(type: :utc_datetime)
    end
  end
end
