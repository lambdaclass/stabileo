defmodule StabileoSites.DocumentsConcurrencyTest do
  use ExUnit.Case, async: false

  import Ecto.Query
  import StabileoSites.SiteCase

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoRepo.{Factory, Features, Repo, SystemSettings}
  alias StabileoRepo.Schemas.{Account, SiteDocument, SiteDocumentVersion, SiteFile}
  alias StabileoSites.{Documents, Files}

  setup do
    Sandbox.mode(Repo, :auto)
    {:ok, _} = Features.set_sites_enabled(true)
    boss = Factory.insert(:account)

    on_exit(fn ->
      Sandbox.mode(Repo, :auto)
      Repo.delete_all(from(a in Account, where: a.id == ^boss.id))
      SystemSettings.delete("sites_enabled")
      Sandbox.mode(Repo, :manual)
    end)

    %{scope: open_site(boss), boss: boss}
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

  test "versions added at once leave one in force, and none lost", %{scope: scope, boss: boss} do
    document = issued(scope)

    results =
      race(8, fn i ->
        Documents.add_version(boss, scope.site.id, document.id, %{
          "label" => "#{i}",
          "body" => "v#{i}"
        })
      end)

    assert Enum.all?(results, &match?({:ok, _}, &1))
    versions = Repo.all(from(v in SiteDocumentVersion, where: v.document_id == ^document.id))
    assert versions |> Enum.map(& &1.position) |> Enum.sort() == Enum.to_list(1..9)
    assert [%{position: 9}] = Enum.filter(versions, & &1.is_current)
  end

  test "one file wanted by several documents at once goes to one", %{scope: scope, boss: boss} do
    file = load(scope)

    results =
      race(6, fn i ->
        Documents.create(boss, scope.site.id, %{
          "kind" => "photo",
          "title" => "F#{i}",
          "version" => %{"file_ids" => [file.id]}
        })
      end)

    assert Enum.count(results, &match?({:ok, _}, &1)) == 1

    assert Repo.aggregate(from(d in SiteDocument, where: d.site_id == ^scope.site.id), :count) ==
             1
  end

  test "one number issued twice at once is taken once", %{scope: scope, boss: boss} do
    ids = for _ <- 1..4, do: draft(scope, %{"number" => "E-03"}).id
    results = race(4, fn i -> Documents.issue(boss, scope.site.id, Enum.at(ids, i - 1)) end)
    assert Enum.count(results, &match?({:ok, _}, &1)) == 1
  end

  test "files loaded at once cannot pass the room of the site", %{scope: scope} do
    received = fn ->
      path = Plug.Upload.random_file!("race")
      File.write!(path, "%PDF-12345")
      %{path: path, bytes: 10, sha256: "x"}
    end

    results = race(8, fn _ -> Files.keep(scope, "a", received.(), 35) end)
    assert Enum.count(results, &match?({:ok, _}, &1)) == 3

    assert Repo.aggregate(from(f in SiteFile, where: f.site_id == ^scope.site.id), :sum, :bytes)
           |> Decimal.to_integer() == 30
  end
end
