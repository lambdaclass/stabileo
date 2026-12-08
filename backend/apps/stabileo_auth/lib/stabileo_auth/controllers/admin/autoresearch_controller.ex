defmodule StabileoAuth.Controllers.Admin.AutoresearchController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.Autoresearch
  alias StabileoAuth.Autoresearch.Submissions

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

  def create_batch(conn, params) do
    with {:ok, result} <- Autoresearch.enqueue_batch(conn.assigns.current_account, params) do
      conn
      |> put_status(:created)
      |> json(%{
        data: %{
          enqueued: Enum.map(result.enqueued, &Autoresearch.serialize_run/1),
          skipped: result.skipped
        }
      })
    end
  end

  def update_priority(conn, %{"id" => id} = params) do
    with {:ok, run} <-
           Autoresearch.update_run_priority(
             conn.assigns.current_account,
             id,
             Map.get(params, "priority")
           ) do
      json(conn, %{data: Autoresearch.serialize_run(run)})
    end
  end

  def requeue_run(conn, %{"id" => id}) do
    with {:ok, run} <- Autoresearch.requeue_run(conn.assigns.current_account, id) do
      conn
      |> put_status(:created)
      |> json(%{data: Autoresearch.serialize_run(run)})
    end
  end

  def show_proof(conn, %{"id" => id}) do
    with {:ok, proof} <- Autoresearch.get_run_proof(id) do
      json(conn, %{data: proof})
    end
  end

  def cancel_run(conn, %{"id" => id}) do
    with {:ok, run} <- Autoresearch.cancel_run(conn.assigns.current_account, id) do
      json(conn, %{data: Autoresearch.serialize_run(run)})
    end
  end

  def index_submissions(conn, params) do
    {submissions, meta} = Submissions.list(params)
    json(conn, %{data: Enum.map(submissions, &Submissions.serialize_admin/1), meta: meta})
  end

  def triage_submission(conn, %{"id" => id} = params) do
    with {:ok, sub} <- Submissions.triage(conn.assigns.current_account, id, params) do
      json(conn, %{data: Submissions.serialize_admin(sub)})
    end
  end

  def promote_submission(conn, %{"id" => id} = params) do
    with {:ok, %{submission: sub, run: run}} <-
           Submissions.promote(conn.assigns.current_account, id, params) do
      conn
      |> put_status(:created)
      |> json(%{
        data: %{
          submission: Submissions.serialize_admin(sub),
          run: Autoresearch.serialize_run(run)
        }
      })
    end
  end
end
