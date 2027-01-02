defmodule StabileoSites.PeopleConcurrencyTest do
  use ExUnit.Case, async: false

  import Ecto.Query
  import StabileoSites.SiteCase

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoRepo.{Factory, Features, Repo, SystemSettings}
  alias StabileoRepo.Schemas.{Account, Site, SiteMember}
  alias StabileoSites.{People, Sites}

  setup do
    Sandbox.mode(Repo, :auto)
    {:ok, _} = Features.set_sites_enabled(true)
    boss = Factory.insert(:account)
    ana = Factory.insert(:account)

    on_exit(fn ->
      Sandbox.mode(Repo, :auto)
      Repo.delete_all(from(a in Account, where: a.id in ^[boss.id, ana.id]))
      SystemSettings.delete("sites_enabled")
      Sandbox.mode(Repo, :manual)
    end)

    %{boss: boss, ana: ana}
  end

  defp race(n, fun) do
    parent = self()

    tasks =
      for i <- 1..n do
        Task.async(fn ->
          send(parent, {:ready, self()})
          receive(do: (:go -> fun.(i)))
        end)
      end

    pids = for _ <- tasks, do: receive(do: ({:ready, pid} -> pid))
    Enum.each(pids, &send(&1, :go))
    Task.await_many(tasks, 15_000)
  end

  test "one link opened eight times at once makes one member", %{boss: boss, ana: ana} do
    scope = open_site(boss)

    {:ok, {_, token}} =
      People.invite(boss, scope.site.id, %{
        "email" => ana.email,
        "party_id" => scope.party.id,
        "access" => "writer"
      })

    results = race(8, fn _ -> People.accept(ana, token) end)
    assert [_one] = Enum.uniq(for {:ok, joined} <- results, do: joined.member.id)
    assert Enum.count(results, &match?({:ok, _}, &1)) == 8

    assert Repo.aggregate(
             from(m in SiteMember,
               where: m.site_id == ^scope.site.id and m.account_id == ^ana.id
             ),
             :count
           ) == 1
  end

  test "one address invited eight times at once has one pending link", %{boss: boss} do
    scope = open_site(boss)

    results =
      race(8, fn _ ->
        People.invite(boss, scope.site.id, %{
          "email" => "x@example.com",
          "party_id" => scope.party.id,
          "access" => "writer"
        })
      end)

    assert Enum.count(results, &match?({:ok, _}, &1)) == 1
    assert {:ok, {[_one], %{total: 1}}} = People.invitations(boss, scope.site.id, %{})
  end

  test "two managers taking each other out at once: the second one no longer can", %{
    boss: boss,
    ana: ana
  } do
    scope = open_site(boss)
    bea = Factory.insert(:account)
    on_exit(fn -> Repo.delete_all(from(a in Account, where: a.id == ^bea.id)) end)
    one = enter(scope, "builder", "manager", ana)
    two = enter(scope, "designer", "manager", bea)

    results =
      race(2, fn
        1 -> People.remove_member(ana, scope.site.id, two.member.id)
        2 -> People.remove_member(bea, scope.site.id, one.member.id)
      end)

    assert Enum.count(results, &match?({:ok, _}, &1)) == 1
    assert Enum.count(results, &(&1 == {:error, :not_found})) == 1
    assert {:ok, {_, %{total: 2}, true}} = People.members(boss, scope.site.id, %{})
  end

  test "saves racing from one revision leave one winner", %{boss: boss} do
    scope = open_site(boss)

    results =
      race(8, fn i ->
        Sites.update(boss, scope.site.id, %{"revision" => 1, "name" => "Nombre #{i}"})
      end)

    assert [{:ok, winner}] = Enum.filter(results, &match?({:ok, _}, &1))
    assert Enum.count(results, &(&1 == {:error, :site_conflict})) == 7
    assert %{revision: 2, name: name} = Repo.get!(Site, scope.site.id)
    assert name == winner.site.name
  end

  test "opening sites at once cannot pass the limit", %{boss: boss} do
    for _ <- 1..48, do: open_site(boss)

    results =
      race(6, fn _ ->
        Sites.create(boss, %{"name" => "N", "party" => %{"name" => "P", "role" => "direction"}})
      end)

    assert Enum.count(results, &match?({:ok, _}, &1)) == 2
    assert Enum.count(results, &(&1 == {:error, :site_limit_reached})) == 4
  end
end
