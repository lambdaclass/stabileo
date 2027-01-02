defmodule StabileoSites.SiteCase do
  @moduledoc "A site with its people, built through the service as the app would."

  alias StabileoRepo.Factory
  alias StabileoSites.{People, Sites}

  def open_site(account, attrs \\ %{}) do
    {:ok, scope} =
      Sites.create(
        account,
        Map.merge(
          %{
            "name" => "Edificio Norte",
            "party" => %{"name" => "Estudio Paz", "role" => "direction"}
          },
          attrs
        )
      )

    scope
  end

  @doc "Lets a new account in through a party of that role and an invitation, and answers it with its scope."
  def enter(scope, role, access, account \\ nil) do
    account = account || Factory.insert(:account)
    manager = scope.account

    {:ok, party} =
      People.add_party(manager, scope.site.id, %{"name" => "#{role} SA", "role" => role})

    {:ok, {_invitation, token}} =
      People.invite(manager, scope.site.id, %{
        "email" => account.email,
        "party_id" => party.id,
        "access" => access
      })

    {:ok, joined} = People.accept(account, token)
    joined
  end
end
