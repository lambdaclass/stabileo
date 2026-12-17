defmodule StabileoMarketing.Controllers.Admin.LifecycleController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.Institutions
  alias StabileoMarketing.Controllers.Admin.Period
  alias StabileoMarketing.{ActiveDefinition, Days, Lifecycle}

  def show(conn, params) do
    with {:ok, range} <- Period.range(params, Days.today()),
         {:ok, definition} <- ActiveDefinition.from_request(params),
         {:ok, members} <- members(params["institution"]) do
      json(conn, %{data: Lifecycle.report(range, definition, members)})
    end
  end

  defp members(id) when id in [nil, ""], do: {:ok, nil}

  defp members(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, Institutions.members(uuid)}
      :error -> {:error, {:validation, %{institution: ["is not an institution id"]}}}
    end
  end
end
