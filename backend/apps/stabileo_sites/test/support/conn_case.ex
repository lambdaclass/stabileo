defmodule StabileoSites.ConnCase do
  @moduledoc "Controller tests against `StabileoSites.Router`, with a sandboxed repo and the service on."

  use ExUnit.CaseTemplate

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoRepo.Features

  using do
    quote do
      import StabileoSites.ConnCase

      import StabileoSites.SiteCase,
        only: [
          open_site: 1,
          open_site: 2,
          enter: 3,
          enter: 4,
          load: 1,
          load: 2,
          load: 3,
          draft: 1,
          draft: 2,
          issued: 1,
          issued: 2
        ]

      alias StabileoRepo.{Factory, Repo}
    end
  end

  setup tags do
    pid = Sandbox.start_owner!(StabileoRepo.Repo, shared: not tags[:async])
    on_exit(fn -> Sandbox.stop_owner(pid) end)
    {:ok, _} = Features.set_user_login_enabled(true)
    {:ok, _} = Features.set_sites_enabled(true)
    :ok
  end

  @router_opts StabileoSites.Router.init([])

  def request(method, path, params \\ %{}, token \\ nil) do
    conn =
      method
      |> Plug.Test.conn(path, params)
      |> Plug.Conn.put_req_header("accept", "application/json")
      |> Plug.Conn.put_req_header("user-agent", "conn-case")

    conn =
      if token, do: Plug.Conn.put_req_header(conn, "authorization", "Bearer #{token}"), else: conn

    StabileoSites.Router.call(conn, @router_opts)
  end

  def json_body(conn, status) do
    assert conn.status == status, "expected #{status}, got #{conn.status}: #{conn.resp_body}"
    Jason.decode!(conn.resp_body)
  end

  def log_in(account), do: elem(StabileoAuth.sign_in(account, %{}, "app"), 1).access_token
end
