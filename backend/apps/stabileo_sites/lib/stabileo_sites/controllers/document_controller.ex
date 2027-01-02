defmodule StabileoSites.Controllers.DocumentController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoSites.{DocumentJSON, Documents}

  def index(conn, %{"id" => id} = params) do
    with {:ok, {rows, meta}} <- Documents.list(me(conn), id, params) do
      json(conn, %{data: Enum.map(rows, &DocumentJSON.row/1), meta: meta})
    end
  end

  def create(conn, %{"id" => id} = params),
    do: conn |> put_status(:created) |> answer(Documents.create(me(conn), id, params))

  def show(conn, %{"id" => id, "document_id" => document}),
    do: answer(conn, Documents.get(me(conn), id, document))

  def update(conn, %{"id" => id, "document_id" => document} = params),
    do: answer(conn, Documents.update(me(conn), id, document, params))

  def add_version(conn, %{"id" => id, "document_id" => document} = params),
    do:
      conn
      |> put_status(:created)
      |> answer(Documents.add_version(me(conn), id, document, params))

  def issue(conn, %{"id" => id, "document_id" => document}),
    do: answer(conn, Documents.issue(me(conn), id, document))

  def close(conn, %{"id" => id, "document_id" => document}),
    do: answer(conn, Documents.close(me(conn), id, document))

  def void(conn, %{"id" => id, "document_id" => document}),
    do: answer(conn, Documents.void(me(conn), id, document))

  defp answer(conn, {:ok, full}), do: json(conn, %{data: DocumentJSON.full(full)})
  defp answer(_conn, error), do: error

  defp me(conn), do: conn.assigns.current_account
end
