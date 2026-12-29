defmodule StabileoAi.Controllers.Admin.PaymentController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAi.AdminReports

  def index(conn, params) do
    {rows, meta} = AdminReports.payments(params)
    json(conn, %{data: rows, meta: meta})
  end
end
