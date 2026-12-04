defmodule StabileoAi.Controllers.Admin.ModelController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.Models

  def index(conn, _params), do: json(conn, %{data: providers()})

  def update(conn, %{"provider" => provider} = params) do
    with :ok <- known(provider),
         {:ok, _model} <- Models.choose(conn.assigns.current_account, provider, params["model"]) do
      json(conn, %{data: providers()})
    end
  end

  defp known(provider),
    do: if(provider in Models.providers(), do: :ok, else: {:error, :not_found})

  defp providers do
    Enum.map(Models.providers(), fn provider ->
      %{
        id: provider,
        available: StabileoAi.api_key(provider) != nil,
        model: Models.active(provider),
        models:
          Enum.map(Models.models(provider), fn model ->
            {:ok, prices} = Models.prices(provider, model)
            Map.put(prices, :id, model)
          end)
      }
    end)
  end
end
