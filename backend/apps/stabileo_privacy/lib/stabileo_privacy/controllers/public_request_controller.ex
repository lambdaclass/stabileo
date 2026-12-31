defmodule StabileoPrivacy.Controllers.PublicRequestController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoPrivacy.{RequestJSON, Requests}

  @fields ~w(kind email name contract details locale)

  def create(conn, params) do
    with {:ok, request} <- Requests.submit_public(Map.take(params, @fields)) do
      conn
      |> put_status(:created)
      |> json(%{data: RequestJSON.public_receipt(request)})
    end
  end
end
