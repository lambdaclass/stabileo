defmodule StabileoSites.Documents do
  @moduledoc """
  The papers of a site. Every read goes through `Access.documents/1`, so a document one may not see
  answers as one that does not exist.
  """

  import Ecto.Query

  alias StabileoRepo.{Listing, Repo}

  alias StabileoRepo.Schemas.{
    SiteDocument,
    SiteDocumentShare,
    SiteDocumentVersion,
    SiteFile,
    SiteMember,
    SiteParty
  }

  alias StabileoSites.{Access, Events, Files}

  @sortable [:updated_at, :inserted_at, :issued_at, :due_on, :number, :title]
  @max_files 20
  @sends %{"service_order" => ~w(direction), "order_note" => ~w(builder subcontractor)}

  def list(account, site_id, params) do
    with {:ok, scope} <- Access.scope(account, site_id) do
      query =
        scope
        |> Access.documents()
        |> filter(:kind, params["kind"])
        |> filter(:state, params["state"])
        |> between(params["party_id"])
        |> search(params["search"])
        |> preload([:from_party, :to_party, current: ^current()])

      {:ok, Listing.paginate(query, params, @sortable, :updated_at, default_dir: :desc)}
    end
  end

  defp current, do: from(v in SiteDocumentVersion, preload: [files: ^files()])
  defp files, do: from(f in SiteFile, order_by: f.position)

  def get(account, site_id, id) do
    with {:ok, scope} <- Access.scope(account, site_id),
         {:ok, document} <- fetch(scope, id) do
      {:ok, {scope, full(scope, document)}}
    end
  end

  defp full(scope, document) do
    versions =
      from(v in SiteDocumentVersion,
        order_by: [desc: v.position],
        preload: [:party, files: ^files()]
      )

    answers = from(d in Access.documents(scope), order_by: d.issued_at, preload: [:from_party])

    document =
      Repo.preload(document, [:party, :from_party, :to_party, :shares, versions: versions],
        force: true
      )

    parties = Repo.all(from(p in SiteParty, where: p.site_id == ^scope.site.id and p.is_active))

    %{
      document: document,
      answers: Repo.all(where(answers, [d], d.answers_id == ^document.id)),
      answered: answered(scope, document),
      seen_by: Enum.filter(parties, &Access.seen_by?(document, &1))
    }
  end

  defp answered(_scope, %{answers_id: nil}), do: nil

  defp answered(scope, %{answers_id: id}),
    do: Repo.one(from(d in Access.documents(scope), where: d.id == ^id, preload: [:from_party]))

  @doc "Takes `version` too, to load a paper in one go. It starts as a draft."
  def create(account, site_id, params) do
    written(account, site_id, fn scope ->
      with {:ok, attrs} <- ends(scope, params),
           {:ok, document} <-
             %SiteDocument{} |> SiteDocument.create_changeset(attrs) |> Repo.insert(),
           :ok <- share(scope, document, params["shared_with"] || []),
           :ok <- first_version(scope, document, params["version"]) do
        Events.add!(scope, "document_added", document.id, %{kind: document.kind})
        {:ok, {scope, full(scope, document)}}
      end
    end)
  end

  defp first_version(_scope, _document, nil), do: :ok
  defp first_version(scope, document, %{} = version), do: insert_version(scope, document, version)
  defp first_version(_scope, _document, _other), do: invalid(:version, "is invalid")

  # -- who it comes from and who it goes to

  defp ends(scope, params) do
    with {:ok, answered} <- answering(scope, params),
         {:ok, from} <- party(scope, :from_party_id, params["from_party_id"] || scope.party.id),
         {:ok, to} <- party(scope, :to_party_id, addressee(answered, params)),
         :ok <- may_send(params["kind"], from),
         :ok <- may_load(scope, params["kind"], from, to) do
      {:ok,
       params
       |> Map.take(~w(kind number title due_on))
       |> Map.merge(%{
         "site_id" => scope.site.id,
         "party_id" => scope.party.id,
         "account_id" => scope.account.id,
         "from_party_id" => from.id,
         "to_party_id" => to && to.id,
         "answers_id" => answered && answered.id
       })}
    end
  end

  defp answering(scope, %{"kind" => "answer", "answers_id" => id} = params) do
    from = params["from_party_id"] || scope.party.id

    case fetch(scope, id) do
      {:ok, %{state: "issued", to_party_id: ^from} = document} -> {:ok, document}
      {:ok, _other} -> invalid(:answers_id, "does not wait for an answer of this party")
      _ -> invalid(:answers_id, "does not exist")
    end
  end

  defp answering(_scope, %{"kind" => "answer"}), do: invalid(:answers_id, "can't be blank")

  defp answering(_scope, %{"answers_id" => id}) when id != nil,
    do: invalid(:answers_id, "is only for answers")

  defp answering(_scope, _params), do: {:ok, nil}

  defp addressee(nil, params), do: params["to_party_id"]
  defp addressee(answered, _params), do: answered.from_party_id

  defp party(_scope, :to_party_id, nil), do: {:ok, nil}

  defp party(scope, field, id) do
    with {:ok, uuid} <- Access.cast_id(id),
         %{is_active: true} = party <- Repo.get_by(SiteParty, id: uuid, site_id: scope.site.id) do
      {:ok, party}
    else
      _ -> invalid(field, "does not exist")
    end
  end

  defp may_send(kind, from) when is_map_key(@sends, kind) do
    if from.role in @sends[kind], do: :ok, else: invalid(:from_party_id, "cannot send this")
  end

  defp may_send(_kind, _from), do: :ok

  # Loading a paper in the name of a party that could do it itself would put words in its mouth.
  defp may_load(%{party: %{id: id}}, _kind, %{id: id}, _to), do: :ok

  defp may_load(scope, kind, from, to) do
    received? = scope.party.role == "direction" or (to != nil and to.id == scope.party.id)

    if received? and not (SiteDocument.binding?(kind) and people?(from)),
      do: :ok,
      else: invalid(:from_party_id, "has to load it itself")
  end

  defp people?(party),
    do: Repo.exists?(from(m in SiteMember, where: m.party_id == ^party.id and m.is_active))

  # -- changes

  @doc "`revision` is the one the client last read. What is open depends on the state and the kind."
  def update(account, site_id, id, params) do
    change(account, site_id, id, [:loader], &save_fields(&1, &2, params))
  end

  defp save_fields(scope, document, params) do
    editable = editable(document)

    with {:ok, revision} <- revision(params["revision"]),
         {:ok, _to} <- party(scope, :to_party_id, params["to_party_id"]),
         :ok <- only(params, editable),
         changeset =
           SiteDocument.update_changeset(%{document | revision: revision}, params, editable),
         {:ok, updated} <- save(changeset),
         :ok <- reshare(scope, updated, params) do
      log_change(scope, document, changeset.changes, params)
      {:ok, updated}
    end
  end

  @fields ~w(title number due_on to_party_id)a

  defp editable(%{state: "draft", kind: "answer"}), do: @fields -- [:to_party_id]
  defp editable(%{state: "draft"}), do: @fields

  defp editable(%{state: "issued", kind: kind}),
    do: if(SiteDocument.binding?(kind), do: [], else: [:title, :number, :due_on])

  defp editable(_document), do: []

  defp only(params, editable) do
    open = Enum.map(editable, &Atom.to_string/1)
    sent = @fields |> Enum.map(&Atom.to_string/1) |> Enum.filter(&is_map_key(params, &1))
    if sent -- open == [], do: :ok, else: {:error, :document_locked}
  end

  defp log_change(_scope, %{state: "draft"}, _changes, _params), do: :ok

  defp log_change(scope, document, changes, params) do
    Events.add!(scope, "document_changed", document.id, %{
      before: Map.take(document, changes |> Map.delete(:revision) |> Map.keys()),
      shared: Map.has_key?(params, "shared_with")
    })
  end

  defp reshare(scope, document, %{"shared_with" => ids}) do
    Repo.delete_all(from(s in SiteDocumentShare, where: s.document_id == ^document.id))
    share(scope, document, ids)
  end

  defp reshare(_scope, _document, _params), do: :ok

  defp share(scope, document, ids) when is_list(ids) do
    found = Enum.map(ids, &party(scope, :shared_with, &1))

    if Enum.all?(found, &match?({:ok, _}, &1)) do
      rows =
        for {:ok, party} <- Enum.uniq(found),
            do: %{site_id: scope.site.id, document_id: document.id, party_id: party.id}

      Repo.insert_all(SiteDocumentShare, rows)
      :ok
    else
      invalid(:shared_with, "does not exist")
    end
  end

  defp share(_scope, _document, _ids), do: invalid(:shared_with, "is invalid")

  def add_version(account, site_id, id, params) do
    change(account, site_id, id, [:loader, :sender], fn scope, document ->
      with :ok <- takes_versions(document),
           :ok <- insert_version(scope, document, params),
           {:ok, touched} <- save(SiteDocument.state_changeset(document, document.state)) do
        Events.add!(scope, "version_added", document.id, %{label: params["label"]})
        {:ok, touched}
      end
    end)
  end

  defp takes_versions(%{state: "draft"}), do: :ok

  defp takes_versions(%{state: "issued", kind: kind}),
    do: if(SiteDocument.binding?(kind), do: {:error, :document_locked}, else: :ok)

  defp takes_versions(_document), do: {:error, :document_locked}

  # The caller holds the document's row, or has just written it: two versions cannot both be last.
  defp insert_version(scope, document, params) do
    versions = from(v in SiteDocumentVersion, where: v.document_id == ^document.id)
    last = Repo.aggregate(versions, :max, :position) || 0

    attrs =
      params
      |> Map.take(~w(label body dated_on))
      |> Map.merge(%{
        "site_id" => scope.site.id,
        "document_id" => document.id,
        "party_id" => scope.party.id,
        "account_id" => scope.account.id,
        "position" => last + 1
      })

    with {:ok, files} <- file_ids(params["file_ids"] || [], params["body"]) do
      Repo.update_all(where(versions, [v], v.is_current),
        set: [is_current: false, replaced_at: now(), updated_at: now()]
      )

      with {:ok, version} <-
             %SiteDocumentVersion{}
             |> SiteDocumentVersion.create_changeset(attrs)
             |> Repo.insert(),
           do: Files.attach(scope, version, files)
    end
  end

  defp file_ids([], body) when body in [nil, ""], do: invalid(:file_ids, "can't be blank")

  defp file_ids(ids, _body) when is_list(ids) and length(ids) <= @max_files, do: {:ok, ids}
  defp file_ids(_ids, _body), do: invalid(:file_ids, "is invalid")

  def issue(account, site_id, id) do
    change(account, site_id, id, [:loader], fn scope, document ->
      with :ok <- from_state(document, ~w(draft)),
           :ok <- complete(document),
           {:ok, issued} <-
             save(SiteDocument.state_changeset(document, "issued", issued_at: now())) do
        Events.add!(scope, "document_issued", document.id, %{number: document.number})
        {:ok, issued}
      end
    end)
  end

  defp complete(document) do
    versions = from(v in SiteDocumentVersion, where: v.document_id == ^document.id)

    cond do
      not Repo.exists?(versions) ->
        {:error, :document_empty}

      SiteDocument.binding?(document.kind) and document.to_party_id == nil ->
        invalid(:to_party_id, "can't be blank")

      Map.has_key?(@sends, document.kind) and document.number in [nil, ""] ->
        invalid(:number, "can't be blank")

      true ->
        :ok
    end
  end

  def close(account, site_id, id),
    do: move(account, site_id, id, ~w(issued), "closed", "document_closed")

  def void(account, site_id, id),
    do: move(account, site_id, id, ~w(draft issued closed), "void", "document_voided")

  defp move(account, site_id, id, from, to, action) do
    change(account, site_id, id, [:loader, :sender], fn scope, document ->
      with :ok <- from_state(document, from),
           {:ok, moved} <- save(SiteDocument.state_changeset(document, to)) do
        Events.add!(scope, action, document.id)
        {:ok, moved}
      end
    end)
  end

  defp from_state(%{state: state}, states),
    do: if(state in states, do: :ok, else: {:error, :document_state})

  defp save(changeset) do
    case Repo.update(changeset, stale_error_field: :revision, force: true) do
      {:error, %{errors: errors} = changeset} ->
        {:error, if(errors[:revision], do: :document_conflict, else: changeset)}

      saved ->
        saved
    end
  end

  # -- common ground

  defp change(account, site_id, id, who, fun) do
    written(account, site_id, fn scope ->
      with {:ok, document} <- fetch(scope, id, lock: true),
           :ok <- may_change(scope, document, who),
           {:ok, changed} <- fun.(scope, document) do
        {:ok, {scope, full(scope, changed)}}
      end
    end)
  end

  defp written(account, site_id, fun) do
    with {:ok, scope} <- Access.scope(account, site_id),
         :ok <- Access.authorize(scope, :write) do
      Repo.transaction(fn -> scope |> fun.() |> or_rollback() end)
    end
  end

  defp or_rollback({:ok, value}), do: value
  defp or_rollback({:error, reason}), do: Repo.rollback(reason)

  def may_change?(scope, document, who),
    do: Access.can?(scope, :write) and may_change(scope, document, who) == :ok

  defp may_change(%{party: %{id: id}}, document, who) do
    allowed =
      (:loader in who and document.party_id == id) or
        (:sender in who and document.from_party_id == id)

    if allowed, do: :ok, else: {:error, :forbidden}
  end

  defp fetch(scope, id, opts \\ []) do
    with {:ok, uuid} <- Access.cast_id(id),
         query = scope |> Access.documents() |> where([d], d.id == ^uuid),
         query = if(opts[:lock], do: lock(query, "FOR UPDATE"), else: query),
         %SiteDocument{} = document <- Repo.one(query) do
      {:ok, document}
    else
      _ -> {:error, :not_found}
    end
  end

  defp filter(query, field, value) when is_binary(value) and value != "",
    do: where(query, [d], field(d, ^field) in ^String.split(value, ","))

  defp filter(query, _field, _value), do: query

  defp between(query, value) when is_binary(value) and value != "" do
    case Access.cast_id(value) do
      {:ok, id} -> where(query, [d], d.from_party_id == ^id or d.to_party_id == ^id)
      _ -> where(query, false)
    end
  end

  defp between(query, _value), do: query

  defp search(query, term) when is_binary(term) and term != "" do
    pattern = "%" <> String.replace(String.trim(term), ~r/[\\%_]/, "\\\\\\0") <> "%"
    where(query, [d], ilike(d.title, ^pattern) or ilike(d.number, ^pattern))
  end

  defp search(query, _term), do: query

  defp revision(n) when is_integer(n) and n > 0, do: {:ok, n}
  defp revision(nil), do: invalid(:revision, "can't be blank")
  defp revision(_other), do: invalid(:revision, "is invalid")

  defp invalid(field, message), do: {:error, {:validation, %{field => [message]}}}
  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
