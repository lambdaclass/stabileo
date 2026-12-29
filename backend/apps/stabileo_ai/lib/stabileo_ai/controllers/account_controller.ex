defmodule StabileoAi.Controllers.AccountController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.{Ledger, LedgerJSON, Models, Payments}

  def show(conn, _params) do
    with :ok <- enabled() do
      account_id = conn.assigns.current_account.id

      json(conn, %{
        data: %{
          balance_micros: Ledger.opening_balance(account_id),
          available: StabileoAi.available?(),
          model: Models.active(),
          max_output_tokens: Models.max_output_tokens(),
          purchases: %{enabled: Payments.available?(), amounts_cents: Payments.amounts_cents()},
          balance_request: balance_request(account_id)
        }
      })
    end
  end

  def usage(conn, params) do
    with :ok <- enabled() do
      {rows, meta} = Ledger.list(conn.assigns.current_account.id, params)
      json(conn, %{data: Enum.map(rows, &LedgerJSON.entry/1), meta: meta})
    end
  end

  def release(conn, _params) do
    with :ok <- enabled(),
         {:ok, released} <- StabileoAi.Requests.release(conn.assigns.current_account.id) do
      json(conn, %{data: %{released: released}})
    end
  end

  defp balance_request(account_id) do
    case StabileoAi.open_balance_request(account_id) do
      nil -> nil
      request -> %{id: request.id, status: request.status, inserted_at: request.inserted_at}
    end
  end

  defp enabled, do: if(StabileoAi.enabled?(), do: :ok, else: {:error, :ai_service_disabled})
end
