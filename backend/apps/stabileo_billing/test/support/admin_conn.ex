defmodule StabileoBilling.AdminConn do
  @moduledoc "Requests to the billing admin router, for the staff side's controller tests."

  @admin StabileoBilling.AdminRouter.init([])

  def admin_request(method, path, params \\ %{}, token \\ nil),
    do:
      StabileoBilling.ConnCase.call(
        StabileoBilling.AdminRouter,
        @admin,
        method,
        path,
        params,
        token
      )
end
