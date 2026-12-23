defmodule StabileoPrivacy.ConnCase do
  @moduledoc "Controller tests against `StabileoPrivacy.Router` and `StabileoPrivacy.AdminRouter`, with a sandboxed repo."

  use ExUnit.CaseTemplate

  alias Ecto.Adapters.SQL.Sandbox

  using do
    quote do
      import Ecto.Query
      import Plug.Conn
      import StabileoPrivacy.ConnCase

      alias StabileoPrivacy.Fixtures
      alias StabileoRepo.{Factory, Repo}
    end
  end

  setup tags do
    pid = Sandbox.start_owner!(StabileoRepo.Repo, shared: not tags[:async])
    on_exit(fn -> Sandbox.stop_owner(pid) end)
    StabileoUtils.RateLimit.reset()
    :ok
  end

  @router_opts StabileoPrivacy.Router.init([])
  @admin_router_opts StabileoPrivacy.AdminRouter.init([])

  def request(method, path, params \\ %{}, token \\ nil, ip \\ {127, 0, 0, 1}) do
    call(StabileoPrivacy.Router, @router_opts, method, path, params, token, ip)
  end

  def admin_request(method, path, params \\ %{}, token \\ nil) do
    call(
      StabileoPrivacy.AdminRouter,
      @admin_router_opts,
      method,
      path,
      params,
      token,
      {127, 0, 0, 1}
    )
  end

  defp call(router, opts, method, path, params, token, ip) do
    conn =
      method
      |> Plug.Test.conn(path, params)
      |> Map.put(:remote_ip, ip)
      |> Plug.Conn.put_req_header("accept", "application/json")
      |> Plug.Conn.put_req_header("user-agent", "conn-case")

    conn =
      if token, do: Plug.Conn.put_req_header(conn, "authorization", "Bearer #{token}"), else: conn

    router.call(conn, opts)
  end

  def json_body(conn, status) do
    assert conn.status == status,
           "expected #{status}, got #{conn.status}: #{conn.resp_body}"

    Jason.decode!(conn.resp_body)
  end

  def log_in(account),
    do: elem(StabileoAuth.sign_in(account, %{}, "app"), 1).access_token

  def admin_log_in(account),
    do:
      elem(StabileoAuth.Admin.login(account.email, StabileoRepo.Factory.password()), 1).access_token
end
