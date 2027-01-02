defmodule StabileoSites.Controllers.PeopleController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoSites.{People, SiteJSON}

  def parties(conn, %{"id" => id} = params) do
    with {:ok, {rows, meta}} <- People.parties(me(conn), id, params) do
      json(conn, %{data: Enum.map(rows, &SiteJSON.party/1), meta: meta})
    end
  end

  def add_party(conn, %{"id" => id} = params) do
    with {:ok, party} <- People.add_party(me(conn), id, params) do
      conn |> put_status(:created) |> json(%{data: SiteJSON.party(party)})
    end
  end

  def update_party(conn, %{"id" => id, "party_id" => party_id} = params) do
    with {:ok, party} <- People.update_party(me(conn), id, party_id, params) do
      json(conn, %{data: SiteJSON.party(party)})
    end
  end

  def remove_party(conn, %{"id" => id, "party_id" => party_id}) do
    with {:ok, party} <- People.remove_party(me(conn), id, party_id) do
      json(conn, %{data: SiteJSON.party(party)})
    end
  end

  def members(conn, %{"id" => id} = params) do
    with {:ok, {rows, meta, manager?}} <- People.members(me(conn), id, params) do
      mine = me(conn).id
      data = Enum.map(rows, &SiteJSON.member(&1, manager? or &1.account_id == mine))
      json(conn, %{data: data, meta: meta})
    end
  end

  def update_member(conn, %{"id" => id, "member_id" => member_id} = params) do
    with {:ok, member} <- People.update_member(me(conn), id, member_id, params) do
      json(conn, %{data: SiteJSON.member(member, true)})
    end
  end

  def remove_member(conn, %{"id" => id, "member_id" => member_id}) do
    with {:ok, member} <- People.remove_member(me(conn), id, member_id) do
      json(conn, %{data: SiteJSON.member(member, true)})
    end
  end

  def invitations(conn, %{"id" => id} = params) do
    with {:ok, {rows, meta}} <- People.invitations(me(conn), id, params) do
      json(conn, %{data: Enum.map(rows, &SiteJSON.invitation/1), meta: meta})
    end
  end

  def invite(conn, %{"id" => id} = params) do
    with {:ok, {invitation, token}} <- People.invite(me(conn), id, params) do
      conn
      |> put_status(:created)
      |> json(%{data: Map.put(SiteJSON.invitation(invitation), :token, token)})
    end
  end

  def revoke(conn, %{"id" => id, "invitation_id" => invitation_id}) do
    with {:ok, invitation} <- People.revoke(me(conn), id, invitation_id) do
      json(conn, %{data: SiteJSON.invitation(invitation)})
    end
  end

  def accept(conn, params) do
    with {:ok, scope} <- People.accept(me(conn), params["token"]) do
      json(conn, %{data: SiteJSON.scope(scope)})
    end
  end

  defp me(conn), do: conn.assigns.current_account
end
