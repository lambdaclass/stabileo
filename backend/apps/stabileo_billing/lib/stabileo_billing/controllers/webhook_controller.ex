defmodule StabileoBilling.Controllers.WebhookController do
  @moduledoc """
  Provider notifications. No session: the provider's signature over the raw body, kept by
  `StabileoWeb.Plugs.Parsers` in `conn.private.raw_body`, is the only thing trusted. Answered 200
  once the notification and the job that applies it are stored, before it is applied, as Paddle
  asks; a bad signature is 400 and a notification that could not be stored is 503, so the provider
  never takes either as delivered.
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

      {:error, :not_stored} ->
        Events.log_rejected(provider, :not_stored)
        conn |> put_status(:service_unavailable) |> json(%{error: "not_stored"})

      {:error, reason} ->
        Events.log_rejected(provider, reason)
        conn |> put_status(:service_unavailable) |> json(%{error: "not_configured"})
    end
  end

  def receive(conn, _params), do: conn |> put_status(:not_found) |> json(%{error: "not_found"})
end
