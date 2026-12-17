defmodule StabileoBilling.Controllers.WebhookController do
  @moduledoc """
  Provider notifications. No session: the provider's signature over the raw body, kept by
  `StabileoWeb.Plugs.Parsers` in `conn.private.raw_body`, is the only thing trusted. Answered 200
  as soon as the notification is stored, applied or not, as Paddle asks; a bad signature is 400
  so the provider never takes it as delivered.
  """

  use StabileoUtils.Controller

  alias StabileoBilling.Events

  def receive(conn, %{"provider" => provider}) when provider in ["paddle", "simulated"] do
    case Events.receive_notification(provider, conn.private[:raw_body] || "", conn.req_headers) do
      {:ok, status} ->
        json(conn, %{received: true, status: status})

      {:error, reason} when reason in [:invalid_signature, :invalid_payload] ->
        Events.log_rejected(provider, reason)
        conn |> put_status(:bad_request) |> json(%{error: to_string(reason)})

      {:error, reason} ->
        Events.log_rejected(provider, reason)
        conn |> put_status(:service_unavailable) |> json(%{error: "not_configured"})
    end
  end

  def receive(conn, _params), do: conn |> put_status(:not_found) |> json(%{error: "not_found"})
end
