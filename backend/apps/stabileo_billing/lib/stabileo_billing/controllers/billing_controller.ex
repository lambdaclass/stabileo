defmodule StabileoBilling.Controllers.BillingController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.Ledger
  alias StabileoBilling.{Account, Catalog, Checkout, JSON}

  def config(conn, _params) do
    provider = StabileoBilling.provider()

    json(conn, %{
      data: %{
        enabled: StabileoBilling.enabled?(),
        mode: StabileoBilling.mode(),
        sandbox: StabileoBilling.sandbox?(),
        on_sale:
          StabileoBilling.enabled?() and StabileoBilling.Sales.open?(StabileoBilling.mode()),
        client: if(provider, do: provider.client_config())
      }
    })
  end

  def catalog(conn, _params) do
    if StabileoBilling.enabled?() do
      json(conn, %{
        data: %{mode: StabileoBilling.mode(), products: Enum.map(Catalog.offer(), &JSON.offer/1)}
      })
    else
      {:error, :billing_disabled}
    end
  end

  def account(conn, _params) do
    with :ok <- enabled() do
      summary = Account.summary(conn.assigns.current_account)

      json(conn, %{
        data: %{
          mode: summary.mode,
          sandbox: summary.sandbox,
          provider: summary.provider,
          plan: summary.plan,
          subscription: JSON.subscription(summary.subscription),
          credits: JSON.credits(summary.credits),
          live_credits: JSON.credits(summary.live_credits),
          entitlements: summary.entitlements,
          top_up:
            Map.take(summary.top_up, [:allowed, :reason, :rule, :quota, :pending_decisions]),
          can_buy: summary.can_buy
        }
      })
    end
  end

  def credit_history(conn, params) do
    with :ok <- enabled() do
      {rows, meta} = Ledger.list(conn.assigns.current_account.id, params, StabileoBilling.mode())
      json(conn, %{data: Enum.map(rows, &StabileoAi.LedgerJSON.entry/1), meta: meta})
    end
  end

  def transactions(conn, params) do
    with :ok <- enabled() do
      {rows, meta} = Account.transactions(conn.assigns.current_account.id, params)
      json(conn, %{data: Enum.map(rows, &JSON.transaction/1), meta: meta})
    end
  end

  def orders(conn, params) do
    with :ok <- enabled() do
      {rows, meta} = Checkout.list(conn.assigns.current_account.id, params)
      json(conn, %{data: Enum.map(rows, &JSON.order/1), meta: meta})
    end
  end

  def checkout(conn, params) do
    with {:ok, order, client} <- Checkout.start(conn.assigns.current_account, params) do
      conn
      |> put_status(:created)
      |> json(%{data: %{order: JSON.order(order), client: client}})
    end
  end

  def refresh(conn, %{"id" => id}) do
    with :ok <- enabled(),
         {:ok, order} <- Checkout.refresh(conn.assigns.current_account, id) do
      json(conn, %{data: JSON.order(order)})
    end
  end

  def cancel(conn, _params),
    do: subscription_reply(conn, Account.cancel(conn.assigns.current_account))

  def reactivate(conn, _params),
    do: subscription_reply(conn, Account.reactivate(conn.assigns.current_account))

  def change(conn, params),
    do: subscription_reply(conn, Account.change_plan(conn.assigns.current_account, params))

  def payment_method(conn, _params) do
    with {:ok, checkout} <- Account.payment_method(conn.assigns.current_account) do
      json(conn, %{data: checkout})
    end
  end

  def portal(conn, _params) do
    with {:ok, url} <- Account.portal(conn.assigns.current_account),
         do: json(conn, %{data: %{url: url}})
  end

  def receipt(conn, %{"id" => id}) do
    with {:ok, url} <- Account.receipt(conn.assigns.current_account, id),
         do: json(conn, %{data: %{url: url}})
  end

  defp subscription_reply(conn, {:ok, sub}), do: json(conn, %{data: JSON.subscription(sub)})
  defp subscription_reply(_conn, error), do: error

  defp enabled, do: if(StabileoBilling.enabled?(), do: :ok, else: {:error, :billing_disabled})
end
