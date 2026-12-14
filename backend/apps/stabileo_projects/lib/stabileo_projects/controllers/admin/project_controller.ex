defmodule StabileoProjects.Controllers.Admin.ProjectController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.AdminAudit
  alias StabileoProjects.{ProjectJSON, Projects}

  def index(conn, params) do
    {rows, meta} = Projects.admin_list(params)
    json(conn, %{data: Enum.map(rows, &row_json/1), meta: meta})
  end

  def content(conn, %{"id" => id}) do
    with {:ok, project} <-
           AdminAudit.run(conn.assigns.current_account, "project.research_download", fn ->
             research_download(id)
           end) do
      json(conn, %{data: ProjectJSON.full(project)})
    end
  end

  defp research_download(id) do
    with {:ok, p} <- Projects.research_content(id),
         do: {:ok, p, {"project", p.id}, %{name: p.name}}
  end

  defp row_json({project, account, research}) do
    project
    |> ProjectJSON.metadata()
    |> Map.merge(%{
      owner: %{id: account.id, email: account.email, name: account.name},
      research_consent: research
    })
  end
end
