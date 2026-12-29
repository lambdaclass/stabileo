defmodule StabileoMarketing.Controllers.Admin.AdAccountsController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoMarketing.{AdAccounts, Days}
  alias StabileoMarketing.Controllers.Admin.Period

  def show(conn, params) do
    today = Days.today()

    with {:ok, range} <- Period.range(params, today) do
      json(conn, %{data: AdAccounts.report(range, today)})
    end
  end
end
