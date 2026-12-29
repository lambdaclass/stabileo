defmodule StabileoAi.Controllers.Admin.AccountController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.{AdminReports, Ledger, LedgerJSON, PaymentJSON, Payments, Requests}

  def index(conn, params) do
    {rows, meta} = AdminReports.accounts(params)
    json(conn, %{data: rows, meta: meta})
  end

  def show(conn, %{"id" => id} = params) do
    with {:ok, account} <- Ledger.fetch_account(id) do
      {rows, meta} = Ledger.list(account.id, params)
      {payments, _meta} = Payments.list(account.id, %{"limit" => 20})

      json(conn, %{
        data: %{
          account_id: account.id,
          email: account.email,
          balance_micros: Ledger.balance(account.id),
          request: AdminReports.open_request(account.id),
          entries: Enum.map(rows, &LedgerJSON.admin_entry/1),
          payments: Enum.map(payments, &PaymentJSON.payment/1)
        },
        meta: meta
      })
    end
  end

  def grant(conn, %{"id" => id} = params) do
    with {:ok, entry} <- Ledger.admin_grant(conn.assigns.current_account, id, params) do
      conn
      |> put_status(:created)
      |> json(%{data: LedgerJSON.admin_entry(entry)})
    end
  end

  def summary(conn, _params), do: json(conn, %{data: Requests.summary()})
end
