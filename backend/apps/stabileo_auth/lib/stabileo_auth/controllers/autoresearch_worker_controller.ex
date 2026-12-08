defmodule StabileoAuth.Controllers.AutoresearchWorkerController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.Autoresearch

  def claim(conn, params) do
    worker_id =
      case Map.get(params, "worker_id") do
        v when is_binary(v) -> v
        _ -> "worker"
      end

    opts = %{
      providers: Map.get(params, "providers"),
      gpu: Map.get(params, "gpu"),
      max_workers: Map.get(params, "max_workers")
    }

    with {:ok, claimed} <- Autoresearch.claim_next_run(worker_id, opts) do
      conn = put_resp_header(conn, "cache-control", "no-store")

      case claimed do
        nil ->
          json(conn, %{data: nil})

        %{run: run, lease_token: lease_token, credentials: credentials} ->
          json(conn, %{
            data: %{
              run: Autoresearch.serialize_run(run),
              lease_token: lease_token,
              credentials: credentials
            }
          })
      end
    end
  end

  def heartbeat(conn, %{"id" => id} = params) do
    with {:ok, %{run: run, should_stop: should_stop}} <- Autoresearch.heartbeat_run(id, params) do
      json(conn, %{data: %{run: Autoresearch.serialize_run(run), should_stop: should_stop}})
    end
  end

  def complete(conn, %{"id" => id} = params) do
    with {:ok, run} <- Autoresearch.complete_run(id, params) do
      json(conn, %{data: Autoresearch.serialize_run(run)})
    end
  end
end
