defmodule StabileoPrivacy.Controllers.Admin.TaskController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.AdminAudit
  alias StabileoPrivacy.{RequestJSON, Tasks}

  def update(conn, %{"id" => id} = params) do
    admin = conn.assigns.current_account

    with {:ok, task} <- fetch(id),
         task = as_seen(task, params),
         {:ok, updated} <-
           AdminAudit.run(admin, "privacy.task", fn -> updated(task, params, admin) end) do
      json(conn, %{data: RequestJSON.task(updated)})
    end
  end

  defp updated(task, params, admin) do
    with {:ok, t} <- Tasks.update(task, Map.take(params, ~w(status evidence_kind note)), admin),
         do:
           {:ok, t, {"privacy_request", t.request_id},
            %{system: t.system, status: t.status, evidence: t.evidence_kind}}
  end

  # What the page showed when the admin answered: a send's outcome may have changed the task since.
  defp as_seen(task, %{"action" => action}) when is_binary(action), do: %{task | action: action}
  defp as_seen(task, _params), do: task

  defp fetch(id) do
    case Tasks.get(id) do
      nil -> {:error, :not_found}
      task -> {:ok, task}
    end
  end
end
