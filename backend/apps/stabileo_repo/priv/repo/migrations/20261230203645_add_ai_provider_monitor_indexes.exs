defmodule StabileoRepo.Repo.Migrations.AddAiProviderMonitorIndexes do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create unique_index(:ai_provider_monitors, [:environment], concurrently: true)
    create unique_index(:ai_provider_readings, [:environment, :taken_at], concurrently: true)

    create unique_index(:ai_provider_alerts, [:environment, :kind],
             where: "status = 'open'",
             name: :ai_provider_alerts_open_index,
             concurrently: true
           )

    create index(:ai_provider_alerts, [:environment, :opened_at], concurrently: true)
    create index(:ai_requests, [:finished_at], concurrently: true)
  end
end
