defmodule StabileoAi.Failures do
  @moduledoc "Why OpenRouter did not answer a request, kept by category and never in its words."

  import Ecto.Query

  require Logger

  alias StabileoAi.{Monitor, ProviderFailure}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.AiRequest

  def note(_request, nil), do: :ok

  def note(%AiRequest{id: id}, %ProviderFailure{category: category} = failure) do
    log(id, failure)
    Repo.update_all(from(r in AiRequest, where: r.id == ^id), set: [failure: category])
    if ProviderFailure.ours?(failure), do: Monitor.refused()
    :ok
  end

  defp log(id, failure) do
    message = "AI request #{id} not answered by OpenRouter: #{failure.category}"
    if ProviderFailure.ours?(failure), do: Logger.error(message), else: Logger.warning(message)
  end
end
