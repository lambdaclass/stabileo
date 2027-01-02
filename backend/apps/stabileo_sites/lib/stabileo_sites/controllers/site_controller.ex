defmodule StabileoSites.Controllers.SiteController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoSites.{Events, SiteJSON, Sites}

  def index(conn, params) do
    with {:ok, {rows, meta}} <- Sites.list(conn.assigns.current_account, params) do
      json(conn, %{data: Enum.map(rows, &SiteJSON.site/1), meta: Map.merge(meta, Sites.limits())})
    end
  end

  def create(conn, params) do
    with {:ok, scope} <- Sites.create(conn.assigns.current_account, params) do
      conn |> put_status(:created) |> json(%{data: SiteJSON.scope(scope)})
    end
  end

  def show(conn, %{"id" => id}) do
    with {:ok, scope} <- Sites.get(conn.assigns.current_account, id) do
      json(conn, %{data: SiteJSON.scope(scope)})
    end
  end

  def update(conn, %{"id" => id} = params) do
    with {:ok, scope} <- Sites.update(conn.assigns.current_account, id, params) do
      json(conn, %{data: SiteJSON.scope(scope)})
    end
  end

  def delete(conn, %{"id" => id}) do
    with {:ok, scope} <- Sites.close(conn.assigns.current_account, id) do
      json(conn, %{data: SiteJSON.scope(scope)})
    end
  end

  def events(conn, %{"id" => id} = params) do
    with {:ok, {rows, meta}} <- Events.list(conn.assigns.current_account, id, params) do
      json(conn, %{data: Enum.map(rows, &SiteJSON.event/1), meta: meta})
    end
  end
end
