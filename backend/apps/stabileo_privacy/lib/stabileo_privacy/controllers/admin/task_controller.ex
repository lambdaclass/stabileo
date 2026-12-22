defmodule StabileoPrivacy.Controllers.Admin.TaskController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.AdminAudit
  alias StabileoPrivacy.{RequestJSON, Requests, Tasks}

  def update(conn, %{"id" => id} = params) do
    admin = conn.assigns.current_account

    with {:ok, task} <- fetch(id),
         {:ok, updated} <-
           AdminAudit.run(admin, "privacy.task", fn -> updated(task, params, admin) end) do
      json(conn, %{data: RequestJSON.task(updated)})
    end
  end

  defp updated(task, params, admin) do
    with {:ok, t} <- Tasks.update(task, Map.take(params, ~w(status note)), admin),
         {:ok, _request} <- Requests.maybe_close(Requests.get(t.request_id)),
         do: {:ok, t, {"privacy_request", t.request_id}, %{system: t.system, status: t.status}}
  end

  defp fetch(id) do
    case Tasks.get(id) do
      nil -> {:error, :not_found}
      task -> {:ok, task}
    end
  end
end
