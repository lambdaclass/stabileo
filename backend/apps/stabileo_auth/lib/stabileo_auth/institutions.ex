defmodule StabileoAuth.Institutions do
  @moduledoc """
  An account belongs to the institution an admin assigned it to (`AccountAnnotation`) or, when
  none was, to the one owning its email's domain or the nearest parent domain: `fi.uba.ar` over
  `uba.ar` for `x@alumnos.fi.uba.ar`.
  """

  import Ecto.Query

  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.{Account, AccountAnnotation, Institution, InstitutionDomain}

  @max_domains 20

  @doc "`{account_id, institution_id, manual?}` for every account, institution nil when none."
  def membership do
    from(a in Account,
      left_join: n in AccountAnnotation,
      on: n.account_id == a.id,
      select: %{
        account_id: a.id,
        institution_id:
          type(
            fragment(
              "COALESCE(?, (SELECT d.institution_id FROM institution_domains d JOIN institutions i ON i.id = d.institution_id WHERE i.is_active AND (split_part(?, '@', 2) = d.domain OR split_part(?, '@', 2) LIKE '%.' || d.domain) ORDER BY length(d.domain) DESC LIMIT 1))",
              n.institution_id,
              a.email,
              a.email
            ),
            Ecto.UUID
          ),
        manual: not is_nil(n.institution_id)
      }
    )
  end

  @doc "Keeps the accounts of one institution, or with none for `\"none\"`."
  def filter(query, "none"),
    do:
      where(
        query,
        [a],
        a.id in subquery(
          from(m in subquery(membership()), where: is_nil(m.institution_id), select: m.account_id)
        )
      )

  def filter(query, id) when is_binary(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> where(query, [a], a.id in subquery(members(uuid)))
      :error -> query
    end
  end

  def filter(query, _id), do: query

  def members(institution_id),
    do:
      from(m in subquery(membership()),
        where: m.institution_id == ^institution_id,
        select: m.account_id
      )

  @doc "Each account's institution: `%{account_id => %{id, name, source}}`, `source` `manual` or `domain`."
  def for_accounts([]), do: %{}

  def for_accounts(account_ids) do
    from(m in subquery(membership()),
      join: i in Institution,
      on: i.id == m.institution_id,
      where: m.account_id in ^account_ids,
      select:
        {m.account_id,
         %{
           id: i.id,
           name: i.name,
           source: fragment("CASE WHEN ? THEN 'manual' ELSE 'domain' END", m.manual)
         }}
    )
    |> Repo.all()
    |> Map.new()
  end

  def counts do
    from(m in subquery(membership()),
      where: not is_nil(m.institution_id),
      group_by: m.institution_id,
      select: {m.institution_id, count(m.account_id)}
    )
    |> Repo.all()
    |> Map.new()
  end

  def list(params) do
    query =
      from(i in Institution,
        where: i.is_active,
        preload: [domains: ^from(d in InstitutionDomain, order_by: d.domain)]
      )
      |> search(params["search"])
      |> kind(params["kind"])

    {rows, meta} =
      Listing.paginate(query, params, [:name, :inserted_at, :country], :name, default_dir: :asc)

    counts = counts()
    {Enum.map(rows, &{&1, Map.get(counts, &1.id, 0)}), meta}
  end

  @doc "Every active institution, by name: the pickers' options."
  def all do
    Repo.all(
      from(i in Institution,
        where: i.is_active,
        order_by: i.name,
        select: %{id: i.id, name: i.name}
      )
    )
  end

  def get(id) do
    with {:ok, uuid} <- Ecto.UUID.cast(id),
         %Institution{is_active: true} = institution <- Repo.get(Institution, uuid) do
      {:ok, Repo.preload(institution, domains: from(d in InstitutionDomain, order_by: d.domain))}
    else
      _ -> {:error, :not_found}
    end
  end

  def create(%Account{} = admin, attrs) do
    Repo.transaction(fn ->
      with {:ok, institution} <-
             %Institution{created_by_id: admin.id}
             |> Institution.changeset(attrs)
             |> Repo.insert(),
           {:ok, institution} <- put_domains(institution, attrs) do
        institution
      else
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  def update(%Institution{} = institution, attrs) do
    Repo.transaction(fn ->
      with {:ok, institution} <- institution |> Institution.changeset(attrs) |> Repo.update(),
           {:ok, institution} <- put_domains(institution, attrs) do
        institution
      else
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  @doc "Frees its domains and its assigned accounts, then hides it."
  def remove(%Institution{} = institution) do
    Repo.transaction(fn ->
      Repo.delete_all(from(d in InstitutionDomain, where: d.institution_id == ^institution.id))

      Repo.update_all(from(n in AccountAnnotation, where: n.institution_id == ^institution.id),
        set: [institution_id: nil]
      )

      institution
      |> Ecto.Changeset.change(is_active: false)
      |> Repo.update!()
      |> Repo.preload(:domains, force: true)
    end)
  end

  defp put_domains(institution, %{"domains" => domains}) when is_list(domains) do
    wanted =
      domains
      |> Enum.filter(&is_binary/1)
      |> Enum.map(&InstitutionDomain.normalize/1)
      |> Enum.reject(&(&1 == ""))
      |> Enum.uniq()

    cond do
      length(wanted) > @max_domains ->
        {:error, {:validation, %{domains: ["at most #{@max_domains}"]}}}

      taken = taken_elsewhere(wanted, institution.id) ->
        {:error,
         {:validation, %{domains: ["#{elem(taken, 0)} already belongs to #{elem(taken, 1)}"]}}}

      true ->
        replace_domains(institution, wanted)
    end
  end

  defp put_domains(institution, _attrs),
    do: {:ok, Repo.preload(institution, :domains, force: true)}

  defp taken_elsewhere(domains, institution_id) do
    Repo.one(
      from(d in InstitutionDomain,
        join: i in assoc(d, :institution),
        where: d.domain in ^domains and d.institution_id != ^institution_id,
        select: {d.domain, i.name},
        limit: 1
      )
    )
  end

  defp replace_domains(institution, wanted) do
    Repo.delete_all(
      from(d in InstitutionDomain,
        where: d.institution_id == ^institution.id and d.domain not in ^wanted
      )
    )

    existing =
      Repo.all(
        from(d in InstitutionDomain, where: d.institution_id == ^institution.id, select: d.domain)
      )

    Enum.reduce_while(wanted -- existing, :ok, fn domain, :ok ->
      case %InstitutionDomain{}
           |> InstitutionDomain.changeset(%{domain: domain, institution_id: institution.id})
           |> Repo.insert() do
        {:ok, _} ->
          {:cont, :ok}

        {:error, changeset} ->
          {:halt, {:error, {:validation, %{domains: domain_errors(domain, changeset)}}}}
      end
    end)
    |> case do
      :ok ->
        {:ok,
         Repo.preload(institution, [domains: from(d in InstitutionDomain, order_by: d.domain)],
           force: true
         )}

      error ->
        error
    end
  end

  defp domain_errors(domain, changeset) do
    changeset
    |> Ecto.Changeset.traverse_errors(fn {msg, _} -> msg end)
    |> Map.get(:domain, ["is invalid"])
    |> Enum.map(&"#{domain}: #{&1}")
  end

  defp search(query, term) when is_binary(term) and term != "" do
    pattern = "%" <> String.replace(String.trim(term), ~r/[\\%_]/, "\\\\\\0") <> "%"

    where(
      query,
      [i],
      ilike(i.name, ^pattern) or
        i.id in subquery(
          from(d in InstitutionDomain, where: ilike(d.domain, ^pattern), select: d.institution_id)
        )
    )
  end

  defp search(query, _term), do: query

  defp kind(query, value) when is_binary(value) and value != "",
    do: where(query, [i], i.kind == ^value)

  defp kind(query, _value), do: query
end
