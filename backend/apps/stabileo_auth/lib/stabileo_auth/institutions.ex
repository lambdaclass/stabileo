defmodule StabileoAuth.Institutions do
  @moduledoc """
  An account belongs to the institution an admin assigned it to (`AccountAnnotation`) or, when
  none was, to the one owning its email's domain or a parent domain: one the admins made over an
  automatic one, then the nearest, so `fi.uba.ar` over `uba.ar` for `x@alumnos.fi.uba.ar`.

  Every email domain that is not a public mailbox (`generic_domain?/1`) gets an automatic
  institution named after it, at sign-up and when the app starts. Editing one makes it the
  admins'. A removed institution keeps its domains, hidden, so they are not made again, and any
  institution the admins make can take them, or an automatic one's.
  """

  import Ecto.Query

  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.{Account, AccountAnnotation, Institution, InstitutionDomain}

  @max_domains 20

  @generic ~w(
    gmail.com googlemail.com hotmail.com hotmail.es hotmail.com.ar hotmail.com.mx hotmail.com.br
    hotmail.fr hotmail.it hotmail.de hotmail.co.uk outlook.com outlook.es outlook.com.ar outlook.fr
    outlook.it outlook.de outlook.com.br live.com live.com.ar live.com.mx live.fr live.it msn.com
    yahoo.com yahoo.com.ar yahoo.es yahoo.com.mx yahoo.com.br yahoo.fr yahoo.it yahoo.de yahoo.co.uk
    ymail.com rocketmail.com icloud.com me.com mac.com aol.com protonmail.com proton.me pm.me
    gmx.com gmx.net gmx.de gmx.es web.de mail.com mail.ru yandex.com yandex.ru zoho.com
    tutanota.com tuta.io hey.com fastmail.com qq.com 163.com 126.com sina.com foxmail.com naver.com
    uol.com.br bol.com.br terra.com.br ig.com.br globo.com fibertel.com.ar arnet.com.ar
    speedy.com.ar ciudad.com.ar libero.it virgilio.it orange.fr free.fr laposte.net sfr.fr
    wanadoo.fr t-online.de freenet.de seznam.cz wp.pl o2.pl interia.pl onet.pl freemail.hu
    citromail.hu example.com example.org example.net
  )
  @shared_tlds ~w(io co me tv ai ly gg fm am to ws cc app dev)

  @doc "`{account_id, institution_id, manual?}` for every account, institution nil when none."
  def membership do
    from(a in Account,
      left_join: n in AccountAnnotation,
      on: n.account_id == a.id,
      left_join: assigned in Institution,
      on: assigned.id == n.institution_id and assigned.is_active,
      select: %{
        account_id: a.id,
        institution_id:
          type(
            fragment(
              "COALESCE(?, (SELECT d.institution_id FROM institution_domains d JOIN institutions i ON i.id = d.institution_id WHERE i.is_active AND d.domain IN (SELECT array_to_string(p[k:], '.') FROM (SELECT string_to_array(split_part(?, '@', 2), '.') AS p) parts, generate_series(1, coalesce(array_length(p, 1), 0)) AS k) ORDER BY i.auto, length(d.domain) DESC LIMIT 1))",
              assigned.id,
              a.email
            ),
            Ecto.UUID
          ),
        manual: not is_nil(assigned.id)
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

  def filter(query, id) when is_binary(id) and id != "" do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> where(query, [a], a.id in subquery(members(uuid)))
      :error -> where(query, false)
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
      on: i.id == m.institution_id and i.is_active,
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
      |> origin(params["origin"])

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
      with {:ok, institution} <-
             institution
             |> Institution.changeset(attrs)
             |> Ecto.Changeset.put_change(:auto, false)
             |> Repo.update(),
           {:ok, institution} <- put_domains(institution, attrs) do
        institution
      else
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  @doc "Frees its assigned accounts and hides it, keeping its domains so they are not made automatic again."
  def remove(%Institution{} = institution) do
    Repo.transaction(fn ->
      Repo.update_all(from(n in AccountAnnotation, where: n.institution_id == ^institution.id),
        set: [institution_id: nil]
      )

      institution
      |> Ecto.Changeset.change(is_active: false)
      |> Repo.update!()
      |> Repo.preload(:domains, force: true)
    end)
  end

  @doc "A public mailbox domain, which says nothing about where its owner works or studies."
  def generic_domain?(domain), do: domain in @generic

  @doc "Makes the automatic institution of an email's domain, unless the domain is public or any institution, even a removed one, already has it or a parent of it."
  def ensure_for_email(email) when is_binary(email) do
    case email |> String.downcase() |> String.split("@") do
      [_, domain] when domain != "" -> ensure_for_domain(domain)
      _ -> :ok
    end
  end

  def ensure_for_email(_email), do: :ok

  @doc "Every account's domain, once: run when the app starts."
  def sync_auto do
    from(a in Account, distinct: true, select: fragment("lower(split_part(?, '@', 2))", a.email))
    |> Repo.all()
    |> Enum.each(&ensure_for_domain/1)
  end

  defp ensure_for_domain(domain) do
    cond do
      generic_domain?(domain) -> :ok
      not valid_domain?(domain) -> :ok
      covered?(domain) -> :ok
      true -> create_auto(domain)
    end
  end

  defp valid_domain?(domain),
    do:
      InstitutionDomain.changeset(%InstitutionDomain{}, %{
        domain: domain,
        institution_id: Ecto.UUID.generate()
      }).valid?

  defp covered?(domain) do
    Repo.exists?(
      from(d in InstitutionDomain,
        where: d.domain == ^domain or fragment("? LIKE '%.' || ?", ^domain, d.domain)
      )
    )
  end

  defp create_auto(domain) do
    attrs = %{name: domain, kind: guess_kind(domain), country: guess_country(domain)}

    Repo.transaction(fn ->
      with {:ok, institution} <-
             %Institution{auto: true} |> Institution.changeset(attrs) |> Repo.insert(),
           {:ok, _domain} <-
             %InstitutionDomain{}
             |> InstitutionDomain.changeset(%{domain: domain, institution_id: institution.id})
             |> Repo.insert() do
        institution
      else
        {:error, reason} -> Repo.rollback(reason)
      end
    end)

    :ok
  end

  defp guess_kind(domain) do
    labels = String.split(domain, ".")

    cond do
      Enum.any?(labels, &(&1 in ~w(edu ac))) -> "university"
      Enum.any?(labels, &(&1 in ~w(gob gov gouv gub mil))) -> "government"
      true -> "other"
    end
  end

  defp guess_country(domain) do
    case domain |> String.split(".") |> List.last() do
      "uk" -> "GB"
      tld when byte_size(tld) == 2 -> if tld in @shared_tlds, do: nil, else: String.upcase(tld)
      _ -> nil
    end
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
        where: i.is_active and not i.auto,
        select: {d.domain, i.name},
        limit: 1
      )
    )
  end

  defp take_over(domains, institution_id) do
    holders =
      Repo.all(
        from(d in InstitutionDomain,
          where: d.domain in ^domains and d.institution_id != ^institution_id,
          select: d.institution_id
        )
      )

    Repo.delete_all(
      from(d in InstitutionDomain,
        where: d.domain in ^domains and d.institution_id != ^institution_id
      )
    )

    {_, emptied} =
      Repo.update_all(
        from(i in Institution,
          where: i.id in ^holders and i.auto and i.is_active,
          where: i.id not in subquery(from(d in InstitutionDomain, select: d.institution_id)),
          select: i.id
        ),
        set: [is_active: false]
      )

    {_, beneath} =
      Repo.update_all(
        from(i in Institution,
          where: i.auto and i.is_active and i.id != ^institution_id,
          where:
            i.id in subquery(
              from(d in InstitutionDomain,
                where:
                  fragment("? LIKE ANY (SELECT '%.' || unnest(?::text[]))", d.domain, ^domains),
                select: d.institution_id
              )
            ),
          select: i.id
        ),
        set: [is_active: false]
      )

    Repo.update_all(
      from(n in AccountAnnotation, where: n.institution_id in ^(emptied ++ beneath)),
      set: [institution_id: institution_id]
    )
  end

  defp replace_domains(institution, wanted) do
    take_over(wanted, institution.id)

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

  defp origin(query, "auto"), do: where(query, [i], i.auto)
  defp origin(query, "manual"), do: where(query, [i], not i.auto)
  defp origin(query, _value), do: query
end
