defmodule StabileoAi.Controllers.AccountController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.{Ledger, LedgerJSON, Models, Payments}

  def show(conn, _params) do
    with :ok <- enabled() do
      json(conn, %{
        data: %{
          balance_micros: Ledger.opening_balance(conn.assigns.current_account.id),
          providers: Enum.map(StabileoAi.providers(), &%{id: &1, models: [Models.active(&1)]}),
          max_output_tokens: Models.max_output_tokens(),
          purchases: %{enabled: Payments.available?(), amounts_cents: Payments.amounts_cents()}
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

  defp enabled, do: if(StabileoAi.enabled?(), do: :ok, else: {:error, :ai_service_disabled})
end
