defmodule StabileoRepo.Repo.Migrations.AddAutoToInstitutions do
  use Ecto.Migration

  def change do
    alter table(:institutions) do
      add :auto, :boolean, null: false, default: false
    end
  end
end
