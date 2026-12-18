defmodule StabileoAi.Controllers.Admin.ModelController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.Models

  def show(conn, _params), do: json(conn, %{data: model()})

  def update(conn, params) do
    with {:ok, _model} <- Models.choose(conn.assigns.current_account, params["model"]) do
      json(conn, %{data: model()})
    end
  end

  defp model do
    %{available: StabileoAi.available?(), model: Models.active(), models: Models.all()}
  end
end
