defmodule StabileoRepo.Repo.Migrations.AddBillingRoleToAdminAllowedEmails do
  use Ecto.Migration

  def change do
    alter table(:admin_allowed_emails) do
      add(:billing_role, :string)
    end
  end
end
