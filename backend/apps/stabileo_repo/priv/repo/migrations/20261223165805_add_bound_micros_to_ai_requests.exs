defmodule StabileoRepo.Repo.Migrations.AddBoundMicrosToAiRequests do
  use Ecto.Migration

  def change do
    alter table(:ai_requests) do
      add :bound_micros, :bigint
    end
  end
end
