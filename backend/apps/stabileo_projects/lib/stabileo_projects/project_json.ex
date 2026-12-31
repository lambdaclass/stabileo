defmodule StabileoProjects.ProjectJSON do
  @moduledoc false

  alias StabileoProjects.Projects

  def metadata(project) do
    %{
      id: project.id,
      name: project.name,
      app_mode: project.app_mode,
      content_bytes: project.content_bytes,
      node_count: project.node_count,
      element_count: project.element_count,
      app_version: project.app_version,
      revision: project.revision,
      inserted_at: project.inserted_at,
      updated_at: project.updated_at
    }
  end

  def full(project), do: Map.put(metadata(project), :content, Projects.decoded_content(project))

  @doc "What a research download carries: the content, without the project's name or owner."
  def research(project) do
    %{
      id: project.id,
      app_mode: project.app_mode,
      content_bytes: project.content_bytes,
      app_version: project.app_version,
      content: Projects.decoded_content(project)
    }
  end
end
