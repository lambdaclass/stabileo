defmodule StabileoBilling.Plugs.Finance do
  @moduledoc "Lets through admins with at least the billing role named in `:role`; reads need `viewer`."

  import Plug.Conn

  def init(opts), do: Keyword.get(opts, :role, "viewer")

  def call(conn, role) do
    needed = if conn.method in ["GET", "HEAD"], do: role, else: "manager"

    if StabileoBilling.Access.allowed?(conn.assigns[:current_account], needed) do
      conn
    else
      conn |> StabileoUtils.FallbackController.call({:error, :finance_forbidden}) |> halt()
    end
  end
end
