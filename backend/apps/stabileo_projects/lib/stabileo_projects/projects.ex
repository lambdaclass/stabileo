defmodule StabileoProjects.Projects do
  @moduledoc false

  import Ecto.Query

  alias StabileoAuth.Consents
  alias StabileoProjects.Content
  alias StabileoRepo.{AccountLock, Features, Listing, Repo}
  alias StabileoRepo.Schemas.{Account, Project}

  @max_compressed 5_000_000
  @max_bytes 50_000_000
  @sortable [:updated_at, :inserted_at, :name, :content_bytes]
  @metadata [
    :id,
    :account_id,
    :name,
    :app_mode,
    :content_bytes,
    :node_count,
    :element_count,
    :app_version,
    :is_active,
    :revision,
    :inserted_at,
    :updated_at
  ]
  @input ~w(name app_mode node_count element_count app_version)

  def limits,
    do: %{
      max_projects: Features.cloud_projects_limit(),
      max_compressed_bytes: @max_compressed,
      max_bytes: @max_bytes
    }

  def list(%Account{id: account_id}, params) do
    with :ok <- enabled() do
      query =
        from(p in Project,
          where: p.account_id == ^account_id and p.is_active,
          select: struct(p, ^@metadata)
        )
        |> search(params["search"])

      {rows, meta} = Listing.paginate(query, params, @sortable, :updated_at, default_dir: :desc)
      {:ok, {rows, Map.put(meta, :used, active_count(account_id))}}
    end
  end

  def get(%Account{} = account, id) do
    with :ok <- enabled() do
      fetch(account, id)
    end
  end

  @doc "Counts under an advisory lock on the account, so two saves at once cannot pass the limit."
  def create(%Account{id: account_id}, params) do
    with :ok <- enabled(),
         {:ok, attrs} <- attrs(params, :create) do
      Repo.transaction(fn -> insert_locked(account_id, attrs) end)
    end
  end

  defp insert_locked(account_id, attrs) do
    AccountLock.share!(account_id)
    lock_account(account_id)

    with :ok <- below_limit(account_id),
         {:ok, project} <-
           %Project{}
           |> Project.create_changeset(Map.put(attrs, :account_id, account_id))
           |> Repo.insert() do
      project
    else
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  @doc "`revision` is the one the client last read; another save since then answers `:project_conflict`."
  def update(%Account{} = account, id, params) do
    with :ok <- enabled() do
      Repo.transaction(fn -> update_locked(account, id, params) end)
    end
  end

  defp update_locked(account, id, params) do
    AccountLock.share!(account.id)

    with {:ok, project} <- fetch(account, id),
         {:ok, revision} <- revision(params["revision"]),
         {:ok, attrs} <- attrs(params, :update),
         {:ok, saved} <-
           %{project | revision: revision}
           |> Project.update_changeset(attrs)
           |> Repo.update(stale_error_field: :revision)
           |> conflict() do
      saved
    else
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  defp revision(revision) when is_integer(revision) and revision > 0, do: {:ok, revision}
  defp revision(nil), do: {:error, {:validation, %{revision: ["can't be blank"]}}}
  defp revision(_revision), do: {:error, {:validation, %{revision: ["is invalid"]}}}

  defp conflict({:error, %Ecto.Changeset{errors: errors} = changeset}) do
    if Keyword.has_key?(errors, :revision),
      do: {:error, :project_conflict},
      else: {:error, changeset}
  end

  defp conflict(result), do: result

  def delete(%Account{} = account, id, attempts \\ 2) do
    with :ok <- enabled() do
      result = Repo.transaction(fn -> delete_locked(account, id) end)

      if attempts > 1 and result == {:error, :project_conflict},
        do: delete(account, id, attempts - 1),
        else: result
    end
  end

  defp delete_locked(account, id) do
    AccountLock.share!(account.id)

    with {:ok, project} <- fetch(account, id),
         {:ok, purged} <-
           project
           |> Project.purge_changeset()
           |> Repo.update(stale_error_field: :revision)
           |> conflict() do
      purged
    else
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  def decoded_content(%Project{content: gzip}), do: Content.encode(gzip)

  @doc """
  A project's content for research: only while research downloads are enabled and its owner's
  latest research decision is a yes.
  """
  def research_content(id) do
    with true <-
           StabileoRepo.Features.research_downloads_enabled?() ||
             {:error, :research_downloads_suspended},
         {:ok, uuid} <- Ecto.UUID.cast(id),
         %Project{is_active: true} = project <- Repo.get(Project, uuid),
         true <-
           MapSet.member?(Consents.research_granted([project.account_id]), project.account_id) do
      {:ok, project}
    else
      false -> {:error, :research_not_allowed}
      {:error, :research_downloads_suspended} -> {:error, :research_downloads_suspended}
      _ -> {:error, :not_found}
    end
  end

  def admin_list(params) do
    query =
      from(p in Project,
        join: a in assoc(p, :account),
        where: p.is_active,
        select: {struct(p, ^@metadata), a}
      )
      |> admin_filter(:account_id, params["account_id"])
      |> admin_filter(:app_mode, params["app_mode"])
      |> admin_filter(:search, params["search"])
      |> admin_filter(:research, params["research"])

    {rows, meta} = Listing.paginate(query, params, @sortable, :updated_at, default_dir: :desc)

    research =
      rows |> Enum.map(fn {_p, a} -> a.id end) |> Enum.uniq() |> Consents.research_granted()

    {Enum.map(rows, fn {p, a} -> {p, a, MapSet.member?(research, a.id)} end), meta}
  end

  defp enabled do
    if Features.cloud_projects_enabled?(), do: :ok, else: {:error, :cloud_projects_disabled}
  end

  defp fetch(%Account{id: account_id}, id) do
    with {:ok, uuid} <- uuid(id),
         %Project{is_active: true} = project <-
           Repo.get_by(Project, id: uuid, account_id: account_id) do
      {:ok, project}
    else
      _ -> {:error, :not_found}
    end
  end

  defp uuid(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, :not_found}
    end
  end

  defp attrs(params, mode) do
    base = params |> Map.take(@input) |> Map.new(fn {k, v} -> {String.to_existing_atom(k), v} end)

    case {Map.fetch(params, "content"), mode} do
      {:error, :update} ->
        {:ok, base}

      {:error, :create} ->
        {:error, {:validation, %{content: ["can't be blank"]}}}

      {{:ok, encoded}, _} ->
        case Content.decode(encoded, @max_compressed, @max_bytes) do
          {:ok, gzip, bytes} ->
            {:ok, Map.merge(base, %{content: gzip, content_bytes: bytes})}

          {:error, :too_large} ->
            {:error, {:validation, %{content: ["is too large"]}}}

          {:error, :invalid} ->
            {:error, {:validation, %{content: ["must be a gzipped JSON object, base64-encoded"]}}}
        end
    end
  end

  defp lock_account(account_id) do
    Repo.query!("SELECT pg_advisory_xact_lock(hashtext($1))", ["projects:" <> account_id])
  end

  defp below_limit(account_id) do
    if active_count(account_id) < Features.cloud_projects_limit(),
      do: :ok,
      else: {:error, :project_limit_reached}
  end

  defp active_count(account_id) do
    Repo.aggregate(from(p in Project, where: p.account_id == ^account_id and p.is_active), :count)
  end

  defp search(query, term) when is_binary(term) and term != "" do
    where(query, [p], ilike(p.name, ^like(term)))
  end

  defp search(query, _term), do: query

  defp admin_filter(query, _key, value) when value in [nil, ""], do: query
  defp admin_filter(query, _key, value) when not is_binary(value), do: query

  defp admin_filter(query, :account_id, value) do
    case Ecto.UUID.cast(value) do
      {:ok, id} -> where(query, [p], p.account_id == ^id)
      :error -> where(query, false)
    end
  end

  defp admin_filter(query, :app_mode, value), do: where(query, [p], p.app_mode == ^value)

  defp admin_filter(query, :research, "true"),
    do: where(query, [p], p.account_id in subquery(Consents.research_granted_query()))

  defp admin_filter(query, :research, _value), do: query

  defp admin_filter(query, :search, value) do
    pattern = like(value)
    where(query, [p, a], ilike(p.name, ^pattern) or ilike(a.email, ^pattern))
  end

  defp like(term), do: "%" <> String.replace(String.trim(term), ~r/[\\%_]/, "\\\\\\0") <> "%"
end
