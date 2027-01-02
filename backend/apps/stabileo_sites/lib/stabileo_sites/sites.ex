defmodule StabileoSites.Sites do
  @moduledoc false

  import Ecto.Query

  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.{Account, Project, Site, SiteMember, SiteParty}
  alias StabileoSites.{Access, Events}
  alias StabileoSites.Access.Scope

  @max_sites 50
  @sortable [:updated_at, :inserted_at, :name]
  @input ~w(name address country project_id)

  def limits, do: %{max_sites: @max_sites}

  def list(%Account{id: account_id}, params) do
    with :ok <- Access.enabled() do
      query =
        from(s in Site,
          join: m in SiteMember,
          on: m.site_id == s.id and m.account_id == ^account_id and m.is_active,
          where: s.is_active
        )
        |> search(params["search"])

      {rows, meta} = Listing.paginate(query, params, @sortable, :updated_at, default_dir: :desc)
      {:ok, {rows, meta}}
    end
  end

  def get(%Account{} = account, id), do: Access.scope(account, id)

  @doc "Opens the site with its first party and the account as its manager. Counts under an advisory lock on the account."
  def create(%Account{} = account, params) do
    with :ok <- Access.enabled(),
         :ok <- own_project(account, params["project_id"]) do
      Repo.transaction(fn -> open_locked(account, params) end)
    end
  end

  defp open_locked(account, params) do
    Repo.query!("SELECT pg_advisory_xact_lock(hashtext($1))", ["sites:" <> account.id])

    with :ok <- below_limit(account.id),
         {:ok, site} <- insert_site(account, params),
         {:ok, party} <- insert_party(site, params["party"]),
         {:ok, member} <- insert_manager(site, party, account) do
      scope = %Scope{account: account, site: site, member: member, party: party}
      Events.add!(scope, "site_opened", site.id, %{name: site.name})
      scope
    else
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  defp insert_site(account, params) do
    %Site{}
    |> Site.create_changeset(params |> Map.take(@input) |> Map.put("account_id", account.id))
    |> Repo.insert()
  end

  defp insert_party(site, %{} = party) do
    attrs = %{"site_id" => site.id, "name" => party["name"], "role" => party["role"]}

    case %SiteParty{} |> SiteParty.create_changeset(attrs) |> Repo.insert() do
      {:ok, party} -> {:ok, party}
      {:error, changeset} -> {:error, {:validation, %{party: messages(changeset)}}}
    end
  end

  defp insert_party(_site, _party), do: {:error, {:validation, %{party: ["can't be blank"]}}}

  defp messages(changeset),
    do: Enum.map(changeset.errors, fn {field, {message, _opts}} -> "#{field} #{message}" end)

  defp insert_manager(site, party, account) do
    %SiteMember{}
    |> SiteMember.create_changeset(%{
      site_id: site.id,
      party_id: party.id,
      account_id: account.id,
      access: "manager"
    })
    |> Repo.insert()
  end

  @doc "`revision` is the one the client last read; another save since then answers `:site_conflict`."
  def update(%Account{} = account, id, params) do
    with {:ok, scope} <- Access.scope(account, id),
         :ok <- Access.authorize(scope, :manage),
         {:ok, revision} <- revision(params["revision"]),
         :ok <- own_project(account, params["project_id"], scope.site.project_id) do
      Repo.transaction(fn -> update_logged(scope, revision, params) end)
    end
  end

  defp update_logged(scope, revision, params) do
    changeset =
      Site.update_changeset(%{scope.site | revision: revision}, Map.take(params, @input))

    case Repo.update(changeset, stale_error_field: :revision, force: true) do
      {:ok, site} ->
        changed = changeset.changes |> Map.delete(:revision) |> Map.keys()
        if changed != [], do: Events.add!(scope, "site_changed", site.id, %{fields: changed})
        %{scope | site: site}

      {:error, %{errors: errors} = changeset} ->
        Repo.rollback(if errors[:revision], do: :site_conflict, else: changeset)
    end
  end

  defp revision(n) when is_integer(n) and n > 0, do: {:ok, n}
  defp revision(nil), do: {:error, {:validation, %{revision: ["can't be blank"]}}}
  defp revision(_other), do: {:error, {:validation, %{revision: ["is invalid"]}}}

  def close(%Account{} = account, id) do
    with {:ok, scope} <- Access.scope(account, id),
         :ok <- Access.authorize(scope, :close),
         {:ok, site} <- scope.site |> Site.close_changeset() |> Repo.update() do
      {:ok, %{scope | site: site}}
    end
  end

  defp own_project(account, project_id, current \\ nil)
  defp own_project(_account, nil, _current), do: :ok
  defp own_project(_account, same, same), do: :ok

  defp own_project(%Account{id: account_id}, project_id, _current) do
    with {:ok, id} <- Access.cast_id(project_id),
         true <-
           Repo.exists?(
             from(p in Project,
               where: p.id == ^id and p.account_id == ^account_id and p.is_active
             )
           ) do
      :ok
    else
      _ -> {:error, {:validation, %{project_id: ["does not exist"]}}}
    end
  end

  defp below_limit(account_id) do
    count =
      Repo.aggregate(from(s in Site, where: s.account_id == ^account_id and s.is_active), :count)

    if count < @max_sites, do: :ok, else: {:error, :site_limit_reached}
  end

  defp search(query, term) when is_binary(term) and term != "" do
    pattern = "%" <> String.replace(String.trim(term), ~r/[\\%_]/, "\\\\\\0") <> "%"
    where(query, [s], ilike(s.name, ^pattern) or ilike(s.address, ^pattern))
  end

  defp search(query, _term), do: query
end
