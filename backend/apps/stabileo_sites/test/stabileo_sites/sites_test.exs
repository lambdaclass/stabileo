defmodule StabileoSites.SitesTest do
  use StabileoRepo.DataCase, async: true

  import StabileoSites.SiteCase

  alias StabileoRepo.{Factory, Features}
  alias StabileoRepo.Schemas.{Project, Site, SiteEvent, SiteMember, SiteParty}
  alias StabileoSites.{Events, Sites}

  setup do
    {:ok, _} = Features.set_sites_enabled(true)
    %{account: Factory.insert(:account)}
  end

  defp project(account) do
    %Project{}
    |> Project.create_changeset(%{
      account_id: account.id,
      name: "Torre",
      app_mode: "pro",
      content: "x",
      content_bytes: 1
    })
    |> Repo.insert!()
  end

  test "opening a site writes its first party, its manager and who did it", %{account: account} do
    scope = open_site(account, %{"name" => "  Edificio Norte ", "country" => "ar"})

    site = Repo.get!(Site, scope.site.id)
    assert {site.name, site.country, site.account_id} == {"Edificio Norte", "AR", account.id}
    assert [%{name: "Estudio Paz", role: "direction", id: party_id}] = Repo.all(SiteParty)
    assert [%{access: "manager", party_id: ^party_id, account_id: member}] = Repo.all(SiteMember)
    assert member == account.id

    assert [%{action: "site_opened", account_id: ^member, party_id: ^party_id}] =
             Repo.all(SiteEvent)
  end

  test "a site that cannot be opened leaves nothing written", %{account: account} do
    assert {:error, {:validation, %{party: ["role is invalid"]}}} =
             Sites.create(account, %{"name" => "A", "party" => %{"name" => "B", "role" => "boss"}})

    assert {:error, {:validation, %{party: ["can't be blank"]}}} =
             Sites.create(account, %{"name" => "A"})

    assert {:error, %Ecto.Changeset{} = changeset} =
             Sites.create(account, %{
               "name" => " ",
               "party" => %{"name" => "B", "role" => "direction"}
             })

    assert %{name: ["can't be blank"]} = errors_on(changeset)

    assert [Site, SiteParty, SiteMember, SiteEvent] |> Enum.map(&Repo.aggregate(&1, :count)) == [
             0,
             0,
             0,
             0
           ]
  end

  test "the owner never comes from the input, and only one's own project can be linked", %{
    account: account
  } do
    other = Factory.insert(:account)
    mine = project(account)
    theirs = project(other)

    scope = open_site(account, %{"account_id" => other.id, "project_id" => mine.id})
    assert Repo.get!(Site, scope.site.id).account_id == account.id
    assert Repo.get!(Site, scope.site.id).project_id == mine.id

    for id <- [theirs.id, Ecto.UUID.generate(), "no"] do
      assert {:error, {:validation, %{project_id: ["does not exist"]}}} =
               Sites.update(account, scope.site.id, %{"revision" => 1, "project_id" => id})
    end
  end

  test "a manager of another firm renames the site without owning its project", %{
    account: account
  } do
    scope = open_site(account, %{"project_id" => project(account).id})
    manager = enter(scope, "builder", "manager")

    assert {:ok, %{site: %{name: "Torre Sur", revision: 2}}} =
             Sites.update(manager.account, scope.site.id, %{
               "revision" => 1,
               "name" => "Torre Sur",
               "project_id" => scope.site.project_id
             })
  end

  test "deleting the project keeps the site and its papers", %{account: account} do
    project = project(account)
    scope = open_site(account, %{"project_id" => project.id})
    Repo.delete!(project)
    assert %{project_id: nil, is_active: true} = Repo.get!(Site, scope.site.id)
  end

  test "a save over a newer one is refused, and the newer one stays", %{account: account} do
    scope = open_site(account)
    {:ok, _} = Sites.update(account, scope.site.id, %{"revision" => 1, "name" => "Primera"})

    assert {:error, :site_conflict} =
             Sites.update(account, scope.site.id, %{"revision" => 1, "name" => "Segunda"})

    assert {:error, :site_conflict} = Sites.update(account, scope.site.id, %{"revision" => 1})
    assert Repo.get!(Site, scope.site.id).name == "Primera"

    assert {:error, {:validation, %{revision: ["can't be blank"]}}} =
             Sites.update(account, scope.site.id, %{"name" => "X"})
  end

  test "the list has the sites one is in, whoever opened them, and no other", %{account: account} do
    mine = open_site(account, %{"name" => "Mía"})
    hers = open_site(Factory.insert(:account), %{"name" => "Ajena"})
    shared = open_site(Factory.insert(:account), %{"name" => "Compartida"})
    enter(shared, "laboratory", "reader", account)

    assert {:ok, {rows, %{total: 2}}} =
             Sites.list(account, %{"sort_by" => "name", "sort_dir" => "asc"})

    assert Enum.map(rows, & &1.id) == [shared.site.id, mine.site.id]
    assert {:error, :not_found} = Sites.get(account, hers.site.id)
    assert {:ok, {[%{name: "Mía"}], _}} = Sites.list(account, %{"search" => "mí"})
    assert {:ok, {[], _}} = Sites.list(account, %{"search" => "%"})
  end

  test "only who opened the site closes it, and a closed site is gone for everyone", %{
    account: account
  } do
    scope = open_site(account)
    manager = enter(scope, "builder", "manager")

    assert {:error, :forbidden} = Sites.close(manager.account, scope.site.id)
    assert {:ok, _} = Sites.close(account, scope.site.id)
    refute Repo.get!(Site, scope.site.id).is_active

    for who <- [account, manager.account],
        do: assert({:error, :not_found} = Sites.get(who, scope.site.id))
  end

  test "the history is in order and only managers read it", %{account: account} do
    scope = open_site(account)
    reader = enter(scope, "owner", "reader")
    {:ok, _} = Sites.update(account, scope.site.id, %{"revision" => 1, "address" => "Calle 1"})

    assert {:ok, {rows, %{total: 5}}} =
             Events.list(account, scope.site.id, %{"sort_dir" => "asc"})

    assert Enum.map(rows, & &1.action) ==
             ~w(site_opened party_added invitation_sent member_joined site_changed)

    assert List.last(rows).details == %{"fields" => ["address"]}
    assert {:error, :forbidden} = Events.list(reader.account, scope.site.id, %{})
  end

  test "with the service off nothing answers", %{account: account} do
    scope = open_site(account)
    {:ok, _} = Features.set_sites_enabled(false)

    assert {:error, :sites_disabled} = Sites.list(account, %{})
    assert {:error, :sites_disabled} = Sites.get(account, scope.site.id)
    assert {:error, :sites_disabled} = Sites.create(account, %{})
    assert {:error, :sites_disabled} = StabileoSites.People.accept(account, "x")
  end
end
