defmodule StabileoAi.Controllers.PurchaseController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.{PaymentJSON, Payments}

  def index(conn, params) do
    if StabileoAi.enabled?() do
      {rows, meta} = Payments.list(conn.assigns.current_account.id, params)
      json(conn, %{data: Enum.map(rows, &PaymentJSON.payment/1), meta: meta})
    else
      {:error, :ai_service_disabled}
    end
  end

  def create(conn, params) do
    with {:ok, payment, url} <- Payments.start(conn.assigns.current_account, params, return_url()) do
      conn
      |> put_status(:created)
      |> json(%{data: Map.put(PaymentJSON.payment(payment), :checkout_url, url)})
    end
  end

  def refresh(conn, %{"id" => id}) do
    with {:ok, payment} <- Payments.refresh(conn.assigns.current_account, id) do
      json(conn, %{data: PaymentJSON.payment(payment)})
    end
  end

  defp return_url do
    (Application.get_env(:stabileo_auth, :app_frontend_url) || "") <> "/ai-payment.html"
  end
end
