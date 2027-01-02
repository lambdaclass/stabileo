defmodule StabileoSites.WhoSeesWhatTest do
  @moduledoc """
  One site with a party of each role, one document of each way a paper can travel, and another site
  beside it. What each one sees is written by hand here, and every door is tried against it.
  """

  use StabileoRepo.DataCase, async: true

  import StabileoSites.SiteCase

  alias StabileoRepo.{Factory, Features}
  alias StabileoRepo.Schemas.{SiteDocumentShare, SiteMember}
  alias StabileoSites.{Access, Documents, Events, Files, People}

  @roles ~w(direction designer builder subcontractor laboratory inspection owner)

  setup do
    {:ok, _} = Features.set_sites_enabled(true)
    boss = open_site(Factory.insert(:account))

    people =
      for role <- tl(@roles),
          into: %{"direction" => boss},
          do: {role, enter(boss, role, "manager")}

    other = open_site(Factory.insert(:account), %{"name" => "Otra obra"})
    at = fn role -> people[role].party.id end

    documents = %{
      drawing_for_all: issued(boss, %{"title" => "secreto drawing"}),
      draft_of_direction: draft(boss, %{"title" => "secreto draft"}),
      draft_of_builder: draft(people["builder"], %{"title" => "secreto draft builder"}),
      direction_to_owner:
        issued(boss, %{
          "kind" => "minutes",
          "title" => "secreto owner",
          "to_party_id" => at.("owner")
        }),
      direction_to_builder:
        issued(boss, %{"title" => "secreto order", "to_party_id" => at.("builder")}),
      builder_to_sub:
        issued(people["builder"], %{
          "title" => "secreto sub",
          "to_party_id" => at.("subcontractor")
        }),
      sub_to_builder_loaded_by_builder:
        issued(people["builder"], %{
          "kind" => "delivery_note",
          "title" => "secreto note",
          "from_party_id" => at.("subcontractor"),
          "to_party_id" => at.("builder")
        }),
      lab_to_builder_shared:
        issued(people["laboratory"], %{
          "kind" => "test_report",
          "title" => "secreto report",
          "to_party_id" => at.("builder"),
          "shared_with" => [at.("inspection")]
        })
    }

    %{people: people, documents: documents, other: other, id: boss.site.id}
  end

  @sees %{
    "direction" =>
      ~w(drawing_for_all draft_of_direction direction_to_owner direction_to_builder builder_to_sub
         sub_to_builder_loaded_by_builder lab_to_builder_shared)a,
    "designer" => ~w(drawing_for_all direction_to_owner direction_to_builder builder_to_sub
         sub_to_builder_loaded_by_builder lab_to_builder_shared)a,
    "builder" => ~w(drawing_for_all draft_of_builder direction_to_builder builder_to_sub
         sub_to_builder_loaded_by_builder lab_to_builder_shared)a,
    "subcontractor" => ~w(drawing_for_all builder_to_sub sub_to_builder_loaded_by_builder)a,
    "laboratory" => ~w(drawing_for_all lab_to_builder_shared)a,
    "inspection" => ~w(drawing_for_all lab_to_builder_shared)a,
    "owner" => ~w(drawing_for_all direction_to_owner)a
  }

  defp file_of(document), do: document.versions |> hd() |> Map.fetch!(:files) |> hd()

  test "each role sees its papers, by every door", %{people: people, documents: documents, id: id} do
    for role <- @roles, {name, document} <- documents do
      account = people[role].account
      sees = name in @sees[role]
      tag = {role, name}

      {:ok, {rows, meta}} = Documents.list(account, id, %{})
      assert meta.total == length(@sees[role])
      assert {tag, Enum.any?(rows, &(&1.id == document.id))} == {tag, sees}

      {:ok, {found, %{total: total}}} = Documents.list(account, id, %{"search" => document.title})
      assert {tag, Enum.any?(found, &(&1.id == document.id))} == {tag, sees}
      assert total == length(found)

      assert {tag, match?({:ok, _}, Documents.get(account, id, document.id))} == {tag, sees}

      assert {tag, match?({:ok, _}, Files.content(account, id, file_of(document).id))} ==
               {tag, sees}

      {:ok, {events, _}} = Events.list(account, id, %{"limit" => "100"})
      assert {tag, Enum.any?(events, &(&1.subject_id == document.id))} == {tag, sees}
    end
  end

  test "what a document says of who sees it is what each one sees", %{
    people: people,
    documents: documents
  } do
    for {name, document} <- documents, role <- @roles do
      document = Repo.preload(document, :shares, force: true)

      assert {name, role, Access.seen_by?(document, people[role].party)} ==
               {name, role, name in @sees[role]}
    end
  end

  test "nothing of it is there for another site, by its own address or through the other one", %{
    documents: documents,
    other: other,
    id: id
  } do
    stranger = other.account
    assert {:error, :not_found} = Documents.list(stranger, id, %{"search" => "secreto"})

    assert {:ok, {[], %{total: 0}}} =
             Documents.list(stranger, other.site.id, %{"search" => "secreto"})

    assert {:error, :not_found} = Files.may_upload(stranger, id)

    for {_name, document} <- documents, site <- [id, other.site.id] do
      file = file_of(document)
      assert {:error, :not_found} = Documents.get(stranger, site, document.id)
      assert {:error, :not_found} = Files.content(stranger, site, file.id)
      assert {:error, :not_found} = Files.discard(stranger, site, file.id)

      assert {:error, :not_found} =
               Documents.add_version(stranger, site, document.id, %{"body" => "x"})

      assert {:error, :not_found} =
               Documents.update(stranger, site, document.id, %{"revision" => 1})

      for action <- [:issue, :close, :void],
          do:
            assert({:error, :not_found} = apply(Documents, action, [stranger, site, document.id]))
    end
  end

  test "whoever leaves the site stops seeing it, and a new party sees by its own role", %{
    people: people,
    documents: documents,
    id: id
  } do
    boss = people["direction"].account
    owner = people["owner"]
    minutes = documents.direction_to_owner

    assert {:ok, _} = Files.content(owner.account, id, file_of(minutes).id)

    {:ok, _} =
      People.update_member(boss, id, owner.member.id, %{
        "party_id" => people["laboratory"].party.id
      })

    assert {:error, :not_found} = Files.content(owner.account, id, file_of(minutes).id)
    assert {:ok, _} = Documents.get(owner.account, id, documents.lab_to_builder_shared.id)

    {:ok, _} = People.remove_member(boss, id, owner.member.id)
    assert {:error, :not_found} = Documents.get(owner.account, id, documents.drawing_for_all.id)
  end

  test "a file nobody took yet is only for who loaded it, even inside the same party", %{
    people: people,
    id: id
  } do
    builder = people["builder"]
    file = load(builder)
    partner = Factory.insert(:account)

    Repo.insert!(%SiteMember{
      site_id: id,
      party_id: builder.party.id,
      account_id: partner.id,
      access: "writer"
    })

    assert {:ok, _} = Files.content(builder.account, id, file.id)

    for who <- [partner, people["direction"].account],
        do: assert({:error, :not_found} = Files.content(who, id, file.id))
  end

  test "whoever is in two sites cannot bring a file from one to the other", %{
    people: people,
    other: other
  } do
    boss = people["direction"]
    here = enter(other, "designer", "writer", boss.account)
    file = load(boss)

    assert {:error, :not_found} = Files.content(boss.account, other.site.id, file.id)
    assert {:error, :not_found} = Files.discard(boss.account, other.site.id, file.id)

    assert {:error, {:validation, %{file_ids: ["does not exist"]}}} =
             Documents.create(boss.account, here.site.id, %{
               "kind" => "photo",
               "title" => "F",
               "version" => %{"file_ids" => [file.id]}
             })
  end

  test "the base itself refuses to share a document with a party of another site", %{
    documents: documents,
    other: other,
    id: id
  } do
    assert_raise Ecto.ConstraintError, fn ->
      Repo.insert!(%SiteDocumentShare{
        site_id: id,
        document_id: documents.drawing_for_all.id,
        party_id: other.party.id
      })
    end
  end
end
