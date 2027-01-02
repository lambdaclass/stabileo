defmodule StabileoRepo.Repo.Migrations.AddFailureToAiRequests do
  use Ecto.Migration

  def change do
    alter table(:ai_requests) do
      add :failure, :string
    end
  end
end
