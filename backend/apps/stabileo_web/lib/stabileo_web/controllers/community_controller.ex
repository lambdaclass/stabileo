defmodule StabileoWeb.CommunityController do
  use StabileoUtils.Controller

  def show(conn, _params) do
    summary = StabileoAuth.Community.summary()

    conn
    |> put_resp_header(
      "cache-control",
      "public, max-age=#{StabileoAuth.Community.max_age(summary)}"
    )
    |> json(%{data: summary})
  end
end
