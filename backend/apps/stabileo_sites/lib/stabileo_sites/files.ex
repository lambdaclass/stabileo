defmodule StabileoSites.Files do
  @moduledoc """
  The originals of a site. A file is loaded on its own and then taken by a version of a document;
  until then only who loaded it sees it.
  """

  import Ecto.Query

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{SiteDocumentVersion, SiteFile}
  alias StabileoSites.{Access, FileFormat, Storage}
  alias StabileoSites.Access.Scope

  @max_file_bytes 50_000_000
  @max_site_bytes 10_000_000_000

  def max_file_bytes, do: @max_file_bytes

  @doc "Before reading a body of many megabytes, whether it has where to go."
  def may_upload(account, site_id) do
    with {:ok, scope} <- Access.scope(account, site_id),
         :ok <- Access.authorize(scope, :write),
         :ok <- Storage.available() do
      {:ok, scope}
    end
  end

  @doc "Keeps what was received at `path`. The row is written first, so that no stored file lacks one."
  def keep(
        %Scope{} = scope,
        name,
        %{path: path, bytes: bytes, sha256: sha256},
        limit \\ @max_site_bytes
      ) do
    with {:ok, format} <- FileFormat.of_file(path),
         attrs = %{name: clean(name), format: format, bytes: bytes, sha256: sha256},
         {:ok, file} <- reserve(scope, attrs, limit) do
      store(file, path)
    end
  end

  defp reserve(scope, attrs, limit) do
    Repo.transaction(fn ->
      Repo.query!("SELECT pg_advisory_xact_lock(hashtext($1))", ["site_files:" <> scope.site.id])
      attrs = Map.merge(attrs, mine(scope))

      with :ok <- room(scope, attrs.bytes, limit),
           {:ok, file} <- %SiteFile{} |> SiteFile.create_changeset(attrs) |> Repo.insert() do
        file
      else
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  defp mine(scope),
    do: %{site_id: scope.site.id, party_id: scope.party.id, account_id: scope.account.id}

  defp room(scope, bytes, limit) do
    used = Repo.aggregate(from(f in SiteFile, where: f.site_id == ^scope.site.id), :sum, :bytes)
    used = if used, do: Decimal.to_integer(used), else: 0
    if used + bytes <= limit, do: :ok, else: {:error, :site_storage_full}
  end

  defp store(file, path) do
    case Storage.put(Storage.key(file), path) do
      :ok ->
        file |> SiteFile.stored_changeset(now()) |> Repo.update()

      {:error, reason} ->
        Repo.delete!(file)
        {:error, reason}
    end
  end

  def content(account, site_id, file_id) do
    with {:ok, scope} <- Access.scope(account, site_id),
         {:ok, file} <- fetch(scope, file_id),
         {:ok, content} <- Storage.get(Storage.key(file)) do
      {:ok, {file, content}}
    end
  end

  @doc "Only one that no document took, and only who loaded it."
  def discard(account, site_id, file_id) do
    with {:ok, scope} <- Access.scope(account, site_id),
         {:ok, id} <- Access.cast_id(file_id),
         {1, [file]} <- Repo.delete_all(select(loose(scope, [id]), [f], f)),
         :ok <- Storage.delete(Storage.key(file)) do
      {:ok, file}
    else
      {0, _} -> {:error, :not_found}
      error -> error
    end
  end

  @doc "Gives the files to a version, in the order of `ids`. Inside the version's transaction."
  def attach(_scope, _version, []), do: :ok

  def attach(scope, version, ids) do
    with {:ok, ids} <- cast_ids(ids),
         {count, _} when count == length(ids) <-
           Repo.update_all(loose(scope, ids), set: [version_id: version.id]) do
      for {id, position} <- Enum.with_index(ids, 1),
          do: Repo.update_all(from(f in SiteFile, where: f.id == ^id), set: [position: position])

      :ok
    else
      _ -> {:error, {:validation, %{file_ids: ["does not exist"]}}}
    end
  end

  defp cast_ids(ids) do
    cast = Enum.map(ids, &Access.cast_id/1)

    if Enum.all?(cast, &match?({:ok, _}, &1)),
      do: {:ok, cast |> Enum.map(&elem(&1, 1)) |> Enum.uniq()},
      else: {:error, :not_found}
  end

  defp loose(scope, ids) do
    from(f in SiteFile,
      where:
        f.id in ^ids and f.site_id == ^scope.site.id and f.account_id == ^scope.account.id and
          is_nil(f.version_id) and not is_nil(f.stored_at)
    )
  end

  defp fetch(scope, file_id) do
    with {:ok, id} <- Access.cast_id(file_id),
         %SiteFile{} = file <- Repo.one(seen(scope, id)) do
      {:ok, file}
    else
      _ -> {:error, :not_found}
    end
  end

  defp seen(scope, id) do
    documents = scope |> Access.documents() |> select([d], d.id)

    versions =
      from(v in SiteDocumentVersion, where: v.document_id in subquery(documents), select: v.id)

    from(f in SiteFile,
      where: f.id == ^id and f.site_id == ^scope.site.id and not is_nil(f.stored_at),
      where:
        f.version_id in subquery(versions) or
          (is_nil(f.version_id) and f.account_id == ^scope.account.id)
    )
  end

  defp clean(name) when is_binary(name) do
    name =
      name
      |> String.replace(~r/[[:cntrl:]]/u, "")
      |> String.split(["/", "\\"])
      |> List.last()
      |> String.trim()

    if name == "", do: "file", else: String.slice(name, -200, 200)
  end

  defp clean(_name), do: "file"

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
