defmodule StabileoRepo.Repo.Migrations.RenameBillingPlanToStabileoPlus do
  use Ecto.Migration

  def up do
    execute("UPDATE billing_products SET name = 'Stabileo+' WHERE key = 'pro' AND name = 'Stabileo Pro'")
  end

  def down do
    execute("UPDATE billing_products SET name = 'Stabileo Pro' WHERE key = 'pro' AND name = 'Stabileo+'")
  end
end
