defmodule StabileoAuth.Controllers.Admin.InstitutionController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.{AdminAudit, Institutions}

  def index(conn, params) do
    {rows, meta} = Institutions.list(params)
    json(conn, %{data: Enum.map(rows, fn {i, n} -> institution_json(i, n) end), meta: meta})
  end

  def options(conn, _params), do: json(conn, %{data: Institutions.all()})

  def show(conn, %{"id" => id}) do
    with {:ok, institution} <- Institutions.get(id) do
      json(conn, %{
        data: institution_json(institution, Map.get(Institutions.counts(), institution.id, 0))
      })
    end
  end

  def create(conn, params) do
    admin = conn.assigns.current_account

    with {:ok, institution} <-
           AdminAudit.run(admin, "institution.create", fn -> do_create(admin, params) end) do
      conn |> put_status(201) |> json(%{data: institution_json(institution, count(institution))})
    end
  end

  def update(conn, %{"id" => id} = params) do
    with {:ok, existing} <- Institutions.get(id),
         {:ok, institution} <-
           AdminAudit.run(conn.assigns.current_account, "institution.update", fn ->
             do_update(existing, params)
           end) do
      json(conn, %{data: institution_json(institution, count(institution))})
    end
  end

  def delete(conn, %{"id" => id}) do
    with {:ok, existing} <- Institutions.get(id),
         {:ok, institution} <-
           AdminAudit.run(conn.assigns.current_account, "institution.remove", fn ->
             do_remove(existing)
           end) do
      json(conn, %{data: institution_json(institution, 0)})
    end
  end

  defp do_create(admin, params) do
    with {:ok, i} <- Institutions.create(admin, params),
         do: {:ok, i, {"institution", i.id}, details(i)}
  end

  defp do_update(existing, params) do
    with {:ok, i} <- Institutions.update(existing, params),
         do: {:ok, i, {"institution", i.id}, details(i)}
  end

  defp do_remove(existing) do
    with {:ok, i} <- Institutions.remove(existing),
         do: {:ok, i, {"institution", i.id}, %{name: i.name}}
  end

  defp count(institution), do: Map.get(Institutions.counts(), institution.id, 0)

  defp details(i), do: %{name: i.name, domains: Enum.map(i.domains, & &1.domain)}

  defp institution_json(i, accounts) do
    %{
      id: i.id,
      name: i.name,
      kind: i.kind,
      country: i.country,
      city: i.city,
      engineering: i.engineering,
      website: i.website,
      notes: i.notes,
      is_active: i.is_active,
      auto: i.auto,
      domains: Enum.map(i.domains, & &1.domain),
      accounts: accounts,
      inserted_at: i.inserted_at,
      updated_at: i.updated_at
    }
  end
end
