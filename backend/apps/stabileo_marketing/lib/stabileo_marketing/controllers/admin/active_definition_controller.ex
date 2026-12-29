defmodule StabileoMarketing.Controllers.Admin.ActiveDefinitionController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.AdminAudit
  alias StabileoMarketing.ActiveDefinition

  def show(conn, _params), do: json(conn, %{data: ActiveDefinition.current()})

  def update(conn, params) do
    with {:ok, definition} <-
           AdminAudit.run(conn.assigns.current_account, "active_definition.update", fn ->
             put(params)
           end) do
      json(conn, %{data: definition})
    end
  end

  defp put(params) do
    with {:ok, definition} <- ActiveDefinition.put(params),
         do: {:ok, definition, {"settings", "active_definition"}, definition}
  end
end
