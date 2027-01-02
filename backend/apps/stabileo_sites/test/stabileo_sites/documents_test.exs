defmodule StabileoSites.DocumentsTest do
  use StabileoRepo.DataCase, async: true

  import StabileoSites.SiteCase

  alias StabileoRepo.{Factory, Features}
  alias StabileoRepo.Schemas.{SiteDocument, SiteDocumentVersion, SiteEvent, SiteFile}
  alias StabileoSites.{Documents, People}

  setup do
    {:ok, _} = Features.set_sites_enabled(true)
    direction = open_site(Factory.insert(:account))
    builder = enter(direction, "builder", "writer")
    %{direction: direction, builder: builder, id: direction.site.id}
  end

  defp create(scope, params), do: Documents.create(scope.account, scope.site.id, params)
  defp add(scope, id, params), do: Documents.add_version(scope.account, scope.site.id, id, params)
  defp act(scope, action, id), do: apply(Documents, action, [scope.account, scope.site.id, id])
  defp text(body), do: %{"body" => body}

  defp order(from, to, attrs \\ %{}) do
    issued(
      from,
      Map.merge(
        %{
          "kind" => "service_order",
          "number" => "#{System.unique_integer([:positive])}",
          "title" => "Reforzar C3",
          "to_party_id" => to.party.id,
          "version" => text("Reforzar la columna C3.")
        },
        attrs
      )
    )
  end

  defp save(scope, document, params) do
    Documents.update(
      scope.account,
      scope.site.id,
      document.id,
      Map.put_new(params, "revision", document.revision)
    )
  end

  test "a paper is loaded in one go, with its file, and starts as a draft", %{
    direction: direction
  } do
    file = load(direction)

    assert {:ok, {_, %{document: document}}} =
             create(direction, %{
               "kind" => "drawing",
               "number" => " E-03 ",
               "title" => "Planta tipo",
               "due_on" => "2027-02-01",
               "version" => %{"label" => "A", "dated_on" => "2027-01-02", "file_ids" => [file.id]}
             })

    saved = Repo.get!(SiteDocument, document.id)
    assert {saved.number, saved.state, saved.due_on} == {"E-03", "draft", ~D[2027-02-01]}
    assert {saved.party_id, saved.from_party_id} == {direction.party.id, direction.party.id}
    assert [version] = Repo.all(SiteDocumentVersion)
    assert {version.label, version.position, version.is_current} == {"A", 1, true}
    assert Repo.get!(SiteFile, file.id).version_id == version.id
  end

  test "what cannot be loaded leaves nothing behind", %{direction: direction, builder: builder} do
    mine = load(direction)
    theirs = load(builder)
    base = %{"kind" => "drawing", "title" => "P"}

    for {version, field} <- [
          {%{"file_ids" => [theirs.id]}, :file_ids},
          {%{"file_ids" => [mine.id, Ecto.UUID.generate()]}, :file_ids},
          {%{"file_ids" => ["no"]}, :file_ids},
          {%{"file_ids" => []}, :file_ids},
          {%{"body" => ""}, :file_ids},
          {"no", :version}
        ] do
      assert {:error, {:validation, %{^field => _}}} =
               create(direction, Map.put(base, "version", version))
    end

    assert {:error, changeset} = create(direction, %{"kind" => "song", "title" => "P"})
    assert %{kind: ["is invalid"]} = errors_on(changeset)
    assert Repo.aggregate(SiteDocument, :count) == 0
    assert Repo.get!(SiteFile, mine.id).version_id == nil
  end

  test "a new version replaces the one in force, and the old one stays as it was", %{
    direction: direction,
    builder: builder,
    id: id
  } do
    document = issued(direction, %{"number" => "E-03"})
    old = Repo.one!(SiteDocumentVersion)
    file = load(direction, "%PDF-1.7\nplano B")
    assert {:ok, _} = add(direction, document.id, %{"label" => "B", "file_ids" => [file.id]})

    {:ok, {_, full}} = Documents.get(builder.account, id, document.id)

    assert [%{label: "B", is_current: true}, %{label: "A", is_current: false} = first] =
             full.document.versions

    assert first.replaced_at
    assert {first.id, first.body, first.dated_on} == {old.id, old.body, old.dated_on}
    assert [%{name: "E-03.pdf"}] = first.files
  end

  test "a file belongs to one version, and only whoever loaded it can use it", %{
    direction: direction
  } do
    file = load(direction)
    draft(direction, %{"version" => %{"file_ids" => [file.id]}})

    assert {:error, {:validation, %{file_ids: _}}} =
             create(direction, %{
               "kind" => "photo",
               "title" => "F",
               "version" => %{"file_ids" => [file.id]}
             })
  end

  test "an order is numbered, addressed, and does not change once issued", %{
    direction: direction,
    builder: builder
  } do
    params = %{"kind" => "service_order", "title" => "O", "version" => text("Texto")}
    {:ok, {_, %{document: loose}}} = create(direction, params)
    assert {:error, {:validation, %{to_party_id: _}}} = act(direction, :issue, loose.id)
    {:ok, {_, %{document: to}}} = save(direction, loose, %{"to_party_id" => builder.party.id})
    assert {:error, {:validation, %{number: _}}} = act(direction, :issue, loose.id)
    {:ok, {_, %{document: ready}}} = save(direction, to, %{"number" => "7"})
    assert {:ok, {_, %{document: done}}} = act(direction, :issue, ready.id)
    assert done.issued_at

    assert {:error, :document_locked} = save(direction, done, %{"title" => "Otra"})
    assert {:error, :document_locked} = add(direction, done.id, text("Otro texto"))
    assert {:error, :document_state} = act(direction, :issue, done.id)
    assert Repo.get!(SiteDocument, done.id).title == "O"
  end

  test "an empty document is not issued", %{direction: direction} do
    {:ok, {_, %{document: empty}}} = create(direction, %{"kind" => "drawing", "title" => "P"})
    assert {:error, :document_empty} = act(direction, :issue, empty.id)
  end

  test "nobody sends an order, a note or an answer in the name of who can do it", %{
    direction: direction,
    builder: builder,
    id: id
  } do
    order = %{"kind" => "service_order", "title" => "O", "number" => "1", "version" => text("T")}

    assert {:error, {:validation, %{from_party_id: ["cannot send this"]}}} =
             create(builder, order)

    assert {:error, {:validation, %{from_party_id: ["has to load it itself"]}}} =
             create(
               builder,
               Map.merge(order, %{
                 "from_party_id" => direction.party.id,
                 "to_party_id" => builder.party.id
               })
             )

    note = %{order | "kind" => "order_note"}

    assert {:error, {:validation, %{from_party_id: ["cannot send this"]}}} =
             create(direction, note)

    {:ok, absent} =
      People.add_party(direction.account, id, %{"name" => "Papel SA", "role" => "builder"})

    assert {:ok, _} =
             create(
               direction,
               Map.merge(note, %{
                 "from_party_id" => absent.id,
                 "to_party_id" => direction.party.id
               })
             )
  end

  test "a delivery note of a supplier is loaded by who received it, and by nobody else", %{
    direction: direction,
    builder: builder,
    id: id
  } do
    {:ok, supplier} =
      People.add_party(direction.account, id, %{"name" => "Hormigones", "role" => "subcontractor"})

    note = %{
      "kind" => "delivery_note",
      "title" => "Remito",
      "number" => "0001-00000123",
      "from_party_id" => supplier.id,
      "version" => text("H-30, 8 m3")
    }

    assert {:ok, _} = create(builder, Map.put(note, "to_party_id", builder.party.id))
    assert {:error, {:validation, %{from_party_id: _}}} = create(builder, note)

    assert {:error, {:validation, %{from_party_id: _}}} =
             create(builder, Map.put(note, "to_party_id", direction.party.id))
  end

  test "two suppliers may share a number, one may not repeat it, and a voided one frees it", %{
    direction: direction,
    builder: builder
  } do
    note = %{"kind" => "delivery_note", "title" => "Remito", "number" => "A-1"}
    first = issued(direction, note)
    issued(builder, note)
    second = draft(direction, %{note | "number" => "a-1"})

    assert {:error, changeset} = act(direction, :issue, second.id)
    assert %{number: ["has already been taken"]} = errors_on(changeset)
    {:ok, _} = act(direction, :void, first.id)
    assert {:ok, _} = act(direction, :issue, second.id)
  end

  test "an answer goes back to who asked, and only from who was asked", %{
    direction: direction,
    builder: builder,
    id: id
  } do
    sub = enter(direction, "subcontractor", "writer")
    order = order(direction, builder, %{"shared_with" => [sub.party.id]})

    answer = %{
      "kind" => "answer",
      "title" => "Hecho",
      "answers_id" => order.id,
      "version" => text("Listo")
    }

    assert {:error, {:validation, %{answers_id: ["does not wait for an answer of this party"]}}} =
             create(sub, answer)

    assert {:error, {:validation, %{answers_id: ["can't be blank"]}}} =
             create(builder, Map.delete(answer, "answers_id"))

    assert {:error, {:validation, %{answers_id: ["is only for answers"]}}} =
             create(builder, %{answer | "kind" => "photo"})

    {:ok, {_, %{document: reply}}} =
      create(builder, Map.put(answer, "to_party_id", sub.party.id))

    assert reply.to_party_id == direction.party.id
    assert {:error, :document_locked} = save(builder, reply, %{"to_party_id" => sub.party.id})

    {:ok, {_, before}} = Documents.get(direction.account, id, order.id)
    assert before.answers == []
    {:ok, _} = act(builder, :issue, reply.id)
    {:ok, {_, after_}} = Documents.get(direction.account, id, order.id)
    assert Enum.map(after_.answers, & &1.id) == [reply.id]
    {:ok, {_, shared}} = Documents.get(sub.account, id, order.id)
    assert shared.answers == []
  end

  test "who sent a paper closes or voids it, whoever loaded issues it, others neither", %{
    direction: direction,
    builder: builder
  } do
    order = order(direction, builder)

    for action <- [:close, :void],
        do: assert({:error, :forbidden} = act(builder, action, order.id))

    assert {:error, :forbidden} = save(builder, order, %{"due_on" => "2027-03-01"})
    assert {:ok, {_, %{document: %{state: "closed"}}}} = act(direction, :close, order.id)
    assert {:error, :document_state} = act(direction, :close, order.id)
    assert {:ok, {_, %{document: %{state: "void"}}}} = act(direction, :void, order.id)
    assert {:error, :document_state} = act(direction, :void, order.id)
  end

  test "a reader writes nothing", %{direction: direction, builder: builder} do
    reader = enter(direction, "designer", "reader")
    drawing = issued(direction)
    assert {:error, :forbidden} = create(reader, %{"kind" => "photo", "title" => "F"})
    assert {:error, :forbidden} = add(reader, drawing.id, text("x"))
    assert {:error, :forbidden} = act(reader, :void, drawing.id)
    assert {:error, :forbidden} = StabileoSites.Files.may_upload(reader.account, reader.site.id)
    assert {:ok, _} = StabileoSites.Files.may_upload(builder.account, builder.site.id)
  end

  test "a change to what was issued keeps what it said before", %{direction: direction} do
    drawing = issued(direction, %{"number" => "E-03"})
    {:ok, {_, %{document: changed}}} = save(direction, drawing, %{"title" => "Planta tipo 2"})
    assert changed.revision == drawing.revision + 1
    event = Repo.get_by!(SiteEvent, action: "document_changed")
    assert event.details == %{"before" => %{"title" => "Planta tipo"}, "shared" => false}
    assert {:error, :document_conflict} = save(direction, drawing, %{"title" => "Vieja"})
    assert {:error, :document_conflict} = save(direction, drawing, %{"shared_with" => []})
    assert Repo.get!(SiteDocument, drawing.id).title == "Planta tipo 2"
  end

  test "sharing is replaced whole, and only with parties of the site", %{
    direction: direction,
    builder: builder,
    id: id
  } do
    lab = enter(direction, "laboratory", "reader")
    other = open_site(Factory.insert(:account))
    order = order(direction, builder)

    assert {:error, {:validation, %{shared_with: _}}} =
             save(direction, order, %{"shared_with" => [lab.party.id, other.party.id]})

    assert {:error, :not_found} = Documents.get(lab.account, id, order.id)
    {:ok, {_, %{document: shared}}} = save(direction, order, %{"shared_with" => [lab.party.id]})
    assert {:ok, _} = Documents.get(lab.account, id, order.id)
    {:ok, _} = save(direction, shared, %{"shared_with" => []})
    assert {:error, :not_found} = Documents.get(lab.account, id, order.id)
  end

  test "the list filters by kind, state, party and words", %{
    direction: direction,
    builder: builder,
    id: id
  } do
    drawing = issued(direction, %{"number" => "E-03", "title" => "Planta tipo"})
    order = order(direction, builder, %{"title" => "Curado 100%"})
    draft = draft(direction, %{"kind" => "photo", "title" => "Foto"})

    ids = fn params ->
      {:ok, {rows, meta}} = Documents.list(direction.account, id, params)
      assert meta.total == length(rows)
      rows |> Enum.map(& &1.id) |> Enum.sort()
    end

    assert ids.(%{}) == Enum.sort([drawing.id, order.id, draft.id])
    assert ids.(%{"kind" => "drawing,photo"}) == Enum.sort([drawing.id, draft.id])
    assert ids.(%{"state" => "issued", "kind" => "drawing"}) == [drawing.id]
    assert ids.(%{"party_id" => builder.party.id}) == [order.id]
    assert ids.(%{"search" => "e-03"}) == [drawing.id]
    assert ids.(%{"search" => "0%"}) == [order.id]
    assert ids.(%{"party_id" => "no"}) == []
  end

  test "a party with papers is not taken out", %{direction: direction, builder: builder, id: id} do
    order(direction, builder)
    {:ok, _} = People.remove_member(direction.account, id, builder.member.id)
    assert {:error, :party_in_use} = People.remove_party(direction.account, id, builder.party.id)
  end
end
