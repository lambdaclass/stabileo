defmodule StabileoBilling.Access do
  @moduledoc """
  Who on staff sees money. Being an admin is not enough: the admin's allowlist row carries a billing
  role, `viewer` (the money pages and exports) or `manager` (also prices, refunds, grants and the
  policy). Read on every request, so taking a role away takes effect at once. Only a manager gives
  or takes a role; the first one is given by a release task or the dev seeds.
  """

  import Ecto.Query

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, AdminAllowedEmail}

  @rank %{nil => 0, "viewer" => 1, "manager" => 2}

  def role(%Account{email: email}) do
    Repo.one(
      from(a in AdminAllowedEmail,
        where: a.email == ^String.downcase(email) and a.is_active,
        select: a.billing_role
      )
    )
  end

  def role(_account), do: nil

  def allowed?(account, needed), do: @rank[role(account)] >= @rank[needed]

  def list do
    Repo.all(
      from(a in AdminAllowedEmail,
        where: a.is_active,
        order_by: a.email,
        select: %{email: a.email, billing_role: a.billing_role}
      )
    )
  end

  def set_role(%Account{} = admin, email, role, params) do
    with {:ok, reason} <- StabileoBilling.Catalog.reason(params),
         %AdminAllowedEmail{} = row <-
           Repo.get_by(AdminAllowedEmail, email: String.downcase(email || ""), is_active: true) ||
             {:error, :not_found},
         true <-
           row.email != String.downcase(admin.email) ||
             {:error, {:validation, %{"email" => ["cannot change your own role"]}}} do
      StabileoBilling.Audit.run(
        admin,
        "billing.role_set",
        fn -> row |> AdminAllowedEmail.billing_role_changeset(role) |> Repo.update() end,
        {"admin_allowed_email", row.id},
        %{email: row.email, role: role, reason: reason}
      )
    end
  end

  @doc "For release tasks and seeds: gives `role` to an allowed admin email."
  def grant!(email, role) when role in ["viewer", "manager"] do
    AdminAllowedEmail
    |> Repo.get_by!(email: String.downcase(email))
    |> AdminAllowedEmail.billing_role_changeset(role)
    |> Repo.update!()
  end
end
