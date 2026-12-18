defmodule StabileoBilling.ConnCase do
  @moduledoc "Controller tests against the billing routers, with a sandboxed repo and the sandbox catalog."

  use ExUnit.CaseTemplate

  using do
    quote do
      use Oban.Testing, repo: StabileoRepo.Repo

      import Ecto.Query
      import StabileoBilling.ConnCase
      import StabileoBilling.DataCase, only: [price: 1, credits: 1, use_provider: 1]

      alias StabileoRepo.{Factory, Repo}
    end
  end

  setup tags do
    StabileoRepo.DataCase.setup_sandbox(tags)
    {:ok, _} = StabileoRepo.Features.set_user_login_enabled(true)
    {:ok, _} = StabileoRepo.Features.set_billing_enabled(true)
    :ok = StabileoBilling.Catalog.ensure_sandbox_catalog()
    :ok
  end

  @router StabileoBilling.Router.init([])

  def request(method, path, params \\ %{}, token \\ nil),
    do: call(StabileoBilling.Router, @router, method, path, params, token)

  @doc false
  def call(router, opts, method, path, params, token) do
    conn =
      method
      |> Plug.Test.conn(path, params)
      |> Plug.Conn.put_req_header("accept", "application/json")
      |> Plug.Conn.put_req_header("user-agent", "conn-case")

    conn =
      if token, do: Plug.Conn.put_req_header(conn, "authorization", "Bearer #{token}"), else: conn

    router.call(conn, opts)
  end

  def json_body(conn, status) do
    assert conn.status == status, "expected #{status}, got #{conn.status}: #{conn.resp_body}"
    Jason.decode!(conn.resp_body)
  end

  def log_in(account), do: elem(StabileoAuth.sign_in(account, %{}, "app"), 1).access_token

  def admin_token(role \\ nil) do
    admin =
      StabileoRepo.Factory.insert(:admin, %{
        email:
          StabileoRepo.Factory.unique_email("finance") |> String.replace(~r/@.*/, "@example.com")
      })

    if role,
      do:
        StabileoRepo.Schemas.AdminAllowedEmail
        |> StabileoRepo.Repo.get_by!(email: admin.email)
        |> StabileoRepo.Schemas.AdminAllowedEmail.billing_role_changeset(role)
        |> StabileoRepo.Repo.update!()

    {admin,
     elem(StabileoAuth.Admin.login(admin.email, StabileoRepo.Factory.password()), 1).access_token}
  end
end
