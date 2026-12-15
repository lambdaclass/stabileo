defmodule StabileoAuth.Controllers.Admin.UserController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.{
    AccountJSON,
    Accounts,
    Admin,
    AdminAccess,
    AdminAudit,
    Annotations,
    Consents,
    Geo,
    Institutions
  }

  def index(conn, params) do
    {rows, meta} = Admin.list_accounts(params)
    json(conn, %{data: rows_json(rows, params), meta: meta})
  end

  def map(conn, params), do: json(conn, %{data: Admin.locations(params)})

  def annotate(conn, %{"id" => id} = params) do
    admin = conn.assigns.current_account

    with {:ok, account} <- fetch(id),
         {:ok, _annotation} <-
           AdminAudit.run(admin, "account.annotate", fn -> do_annotate(account, params, admin) end),
         {:ok, row} <- Admin.get_account(account.id) do
      json(conn, %{data: one_json(row, conn.params)})
    end
  end

  def show(conn, %{"id" => id}) do
    with {:ok, row} <- Admin.get_account(id) do
      json(conn, %{data: one_json(row, conn.params)})
    end
  end

  def disable(conn, %{"id" => id}) do
    admin = conn.assigns.current_account

    with {:ok, account} <- fetch(id),
         {:ok, row} <-
           AdminAudit.run(admin, "account.disable", fn -> do_disable(admin, account) end) do
      json(conn, %{data: one_json(row, conn.params)})
    end
  end

  def enable(conn, %{"id" => id}) do
    with {:ok, account} <- fetch(id),
         {:ok, row} <-
           AdminAudit.run(conn.assigns.current_account, "account.enable", fn ->
             do_enable(account)
           end) do
      json(conn, %{data: one_json(row, conn.params)})
    end
  end

  def force_logout(conn, %{"id" => id}) do
    with {:ok, account} <- fetch(id),
         {:ok, {row, revoked}} <-
           AdminAudit.run(conn.assigns.current_account, "account.force_logout", fn ->
             do_force_logout(account)
           end) do
      json(conn, %{data: one_json(row, conn.params), revoked: revoked})
    end
  end

  defp do_disable(admin, account) do
    with {:ok, row} <- Admin.disable(admin, account),
         do: {:ok, row, {"account", account.id}, %{email: account.email}}
  end

  defp do_annotate(account, params, admin) do
    with {:ok, n} <- Annotations.put(account, params, admin),
         do:
           {:ok, n, {"account", account.id},
            %{
              fields:
                params
                |> Map.take(~w(name company job_title country institution_id notes))
                |> Map.keys()
                |> Enum.sort()
            }}
  end

  defp do_enable(account) do
    with {:ok, row} <- Admin.enable(account),
         do: {:ok, row, {"account", account.id}, %{email: account.email}}
  end

  defp do_force_logout(account) do
    with {:ok, row, revoked} <- Admin.force_logout(account),
         do:
           {:ok, {row, revoked}, {"account", account.id},
            %{email: account.email, revoked: revoked}}
  end

  defp fetch(id) do
    case Accounts.get_account(id) do
      nil -> {:error, :not_found}
      account -> {:ok, account}
    end
  end

  defp one_json(row, params), do: hd(rows_json([row], params))

  # Consents and project counts in one query each for the whole page.
  defp rows_json(rows, params) do
    ids = Enum.map(rows, fn {account, _sessions} -> account.id end)
    consents = Consents.current_for(ids)
    projects = Admin.project_counts(ids)
    extended = Admin.extend(ids, params)
    annotations = Annotations.for_accounts(ids)
    institutions = Institutions.for_accounts(ids)
    places = rows |> Enum.flat_map(fn {a, _} -> [a.signup_ip, a.last_ip] end) |> Geo.lookup_many()

    Enum.map(rows, fn {account, active_sessions} ->
      account
      |> AccountJSON.render()
      |> Map.merge(%{
        is_active: account.is_active,
        last_sign_in_at: account.last_sign_in_at,
        last_active_at: account.last_active_at,
        given_name: account.given_name,
        family_name: account.family_name,
        picture_url: account.picture_url,
        signup_ip: account.signup_ip,
        signup_place: Map.get(places, account.signup_ip),
        last_ip: account.last_ip,
        last_place: Map.get(places, account.last_ip),
        annotation: Annotations.json(Map.get(annotations, account.id)),
        institution: Map.get(institutions, account.id),
        active_sessions: active_sessions,
        is_admin: AdminAccess.admin?(account),
        consents: AccountJSON.consents_json(Map.fetch!(consents, account.id)),
        project_count: Map.get(projects, account.id, 0)
      })
      |> Map.merge(Map.get(extended, account.id, %{}))
    end)
  end
end
