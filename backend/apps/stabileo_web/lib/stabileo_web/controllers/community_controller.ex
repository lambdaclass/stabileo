defmodule StabileoWeb.CommunityController do
  use StabileoUtils.Controller

  def show(conn, _params) do
    conn
    |> put_resp_header("cache-control", "public, max-age=300")
    |> json(%{data: StabileoAuth.Community.summary()})
  end
end
