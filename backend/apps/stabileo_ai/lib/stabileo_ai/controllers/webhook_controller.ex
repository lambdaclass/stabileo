defmodule StabileoAi.Controllers.WebhookController do
  @moduledoc """
  Notifications from payment sources. No session: the source's signature over
  the raw body, kept by `StabileoWeb.Plugs.Parsers` in `conn.private.raw_body`,
  is the only thing trusted.
  """

  use StabileoUtils.Controller

  require Logger

  alias StabileoAi.Payments

  def stripe(conn, _params) do
    case Payments.notify("stripe", conn.private[:raw_body] || "", conn.req_headers) do
      :ok ->
        json(conn, %{received: true})

      {:error, reason} when reason in [:invalid_signature, :invalid_payload] ->
        conn |> put_status(:bad_request) |> json(%{error: to_string(reason)})

      {:error, :amount_mismatch} ->
        Logger.error("Stripe notification for a payment whose amount differs: left for staff")
        json(conn, %{received: true})

      {:error, reason} ->
        Logger.warning("Stripe notification not applied: #{inspect(reason)}")
        conn |> put_status(:service_unavailable) |> json(%{error: "not_applied"})
    end
  end
end
