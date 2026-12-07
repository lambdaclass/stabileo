defmodule StabileoAuth.Controllers.Admin.AutoresearchController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.Autoresearch

  def show(conn, _params) do
    json(conn, %{data: Autoresearch.overview()})
  end

  def update_config(conn, params) do
    with {:ok, overview} <- Autoresearch.update_config(conn.assigns.current_account, params) do
      json(conn, %{data: overview})
    end
  end

  def set_key(conn, %{"provider" => provider} = params) do
    with {:ok, status} <-
           Autoresearch.set_key(conn.assigns.current_account, provider, Map.get(params, "value")) do
      json(conn, %{data: status})
    end
  end

  def clear_key(conn, %{"provider" => provider}) do
    with {:ok, status} <- Autoresearch.clear_key(conn.assigns.current_account, provider) do
      json(conn, %{data: status})
    end
  end

  def verify_key(conn, %{"provider" => provider}) do
    with {:ok, result} <- Autoresearch.verify_key(provider) do
      json(conn, %{data: result})
    end
  end

  def generate_worker_token(conn, _params) do
    with {:ok, result} <- Autoresearch.generate_worker_token(conn.assigns.current_account) do
      conn
      |> put_resp_header("cache-control", "no-store")
      |> put_status(:created)
      |> json(%{data: result})
    end
  end

  def revoke_worker_token(conn, _params) do
    with {:ok, status} <- Autoresearch.revoke_worker_token(conn.assigns.current_account) do
      json(conn, %{data: status})
    end
  end

  def index_runs(conn, params) do
    {runs, meta} = Autoresearch.list_runs(params)
    json(conn, %{data: Enum.map(runs, &Autoresearch.serialize_run/1), meta: meta})
  end

  def create_run(conn, params) do
    with {:ok, run} <- Autoresearch.enqueue_run(conn.assigns.current_account, params) do
      conn
      |> put_status(:created)
      |> json(%{data: Autoresearch.serialize_run(run)})
    end
  end

  def cancel_run(conn, %{"id" => id}) do
    with {:ok, run} <- Autoresearch.cancel_run(conn.assigns.current_account, id) do
      json(conn, %{data: Autoresearch.serialize_run(run)})
    end
  end
end
