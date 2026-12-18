defmodule StabileoRepo.Repo.Migrations.AddCostStatusToAiRequests do
  use Ecto.Migration

  def change do
    alter table(:ai_requests) do
      add :cost_status, :string
    end
  end
end
