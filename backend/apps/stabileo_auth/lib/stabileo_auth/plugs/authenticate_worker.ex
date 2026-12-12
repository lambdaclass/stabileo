defmodule StabileoAuth.Plugs.AuthenticateWorker do
  @moduledoc """
  Fail-closed bearer token authentication for Autoresearch Lean workers.

  Returns `404` when no worker token is active, and `401` when the Bearer header
  is missing or fails constant-time SHA-256 hash comparison.
  """

  @behaviour Plug

  import Plug.Conn

  alias StabileoAuth.Autoresearch

  @impl true
  def init(opts), do: opts

  @impl true
  def call(conn, _opts) do
    case Autoresearch.worker_configured?() do
      false ->
        halt_json(conn, :not_found, "not_found", "Worker endpoint disabled")

      true ->
        verify_bearer(conn)
    end
  end

  defp verify_bearer(conn) do
    case get_req_header(conn, "authorization") do
      ["Bearer " <> presented] when byte_size(presented) > 0 ->
        if Autoresearch.valid_worker_token?(presented),
          do: conn,
          else: halt_json(conn, :unauthorized, "unauthorized", "Invalid worker token")

      _ ->
        halt_json(conn, :unauthorized, "unauthorized", "Invalid worker token")
    end
  end

  defp halt_json(conn, status, code, message) do
    conn
    |> put_resp_content_type("application/json")
    |> send_resp(status, Jason.encode!(%{error: code, message: message}))
    |> halt()
  end
end
