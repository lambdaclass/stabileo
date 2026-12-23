defmodule StabileoWeb.Plugs.Hold do
  @moduledoc """
  While the node is held (`StabileoRepo.Hold`) nothing reads or writes people's data through HTTP:
  only health, which answers 503, and the reception of privacy requests, whose deadlines run
  anyway.
  """

  import Plug.Conn

  alias StabileoRepo.Hold

  def init(opts), do: opts

  def call(conn, _opts) do
    if Hold.open?() or allowed?(conn.method, conn.path_info) do
      conn
    else
      conn
      |> put_resp_content_type("application/json")
      |> put_resp_header("retry-after", "300")
      |> send_resp(
        503,
        ~s({"error":"service_held","message":"The service is being checked and will be back soon"})
      )
      |> halt()
    end
  end

  defp allowed?("GET", ["api", "v1", "health"]), do: true
  defp allowed?("POST", ["api", "v1", "privacy", "requests"]), do: true
  defp allowed?(_method, _path), do: false
end
