defmodule StabileoAuth.Autoresearch.PublicSummary do
  @moduledoc """
  Public, sanitized live snapshot of the Stabileo Autoresearch prover engine
  for `/autoresearch`. Cached in ETS so viral traffic never stampedes Postgres.

  Strict privacy boundary: never returns admin emails, worker hostnames/IDs,
  API key status, USD spend/budget caps, internal admin notes, or raw error
  messages.
  """

  use GenServer

  import Ecto.Query

  alias StabileoAuth.Autoresearch
  alias StabileoAuth.Autoresearch.Workers
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{AutoresearchRun, AutoresearchSubmission}

  @table __MODULE__
  @default_ttl_ms 15_000
  @max_active 8
  @max_queued 8
  @max_proved 6
  @max_gpus 8

  def start_link(_opts), do: GenServer.start_link(__MODULE__, :ok, name: __MODULE__)

  @doc "Return the cached public Autoresearch status summary, recomputing when stale."
  def summary do
    case fresh(System.monotonic_time(:millisecond)) do
      {:ok, value} -> value
      :stale -> GenServer.call(__MODULE__, :refresh, 15_000)
    end
  end

  @doc "Drop the cached summary and bump the generation counter so in-flight refreshes cannot write stale data."
  def invalidate do
    if :ets.whereis(@table) != :undefined do
      try do
        :ets.update_counter(@table, :gen, {2, 1}, {:gen, 0})
        :ets.delete(@table, :summary)
      rescue
        ArgumentError -> :ok
      end
    end

    :ok
  end

  @doc "HTTP `Cache-Control` max-age in seconds for browsers and CDN proxies (`0` disables caching)."
  def max_age, do: max(0, div(ttl_ms(), 1000))

  @impl true
  def init(:ok) do
    :ets.new(@table, [:named_table, :public, read_concurrency: true])
    :ets.insert(@table, {:gen, 0})
    {:ok, nil}
  end

  @impl true
  def handle_call(:refresh, _from, state) do
    now = System.monotonic_time(:millisecond)

    case fresh(now) do
      {:ok, value} ->
        {:reply, value, state}

      :stale ->
        gen_before = current_gen()
        value = compute()
        ttl = ttl_ms()

        if ttl > 0 and current_gen() == gen_before do
          :ets.insert(@table, {:summary, System.monotonic_time(:millisecond) + ttl, value})
        end

        {:reply, value, state}
    end
  end

  defp current_gen do
    case :ets.lookup(@table, :gen) do
      [{:gen, gen}] -> gen
      _ -> 0
    end
  rescue
    ArgumentError -> 0
  end

  defp fresh(now) do
    case :ets.lookup(@table, :summary) do
      [{:summary, expires, value}] when expires > now -> {:ok, value}
      _ -> :stale
    end
  rescue
    ArgumentError -> :stale
  end

  defp ttl_ms do
    Application.get_env(:stabileo_auth, :autoresearch_public_ttl_ms, @default_ttl_ms)
  end

  defp compute do
    workers = Workers.list_recent() |> Enum.filter(&(&1.status == "online"))
    counts = query_run_counts()
    pending_submissions = query_pending_submissions()

    %{
      engine_enabled: Autoresearch.enabled?(),
      workers_online: length(workers),
      workers_gpus: extract_gpus(workers),
      queue: %{
        queued_count: counts.queued_count,
        running_count: counts.running_count,
        completed_count: counts.completed_count,
        proved_count: counts.proved_count,
        attempts_total: counts.attempts_total,
        pending_submissions: pending_submissions
      },
      active_runs: query_active_runs(),
      queued_runs: query_queued_runs(),
      recent_proved: query_recent_proved(),
      updated_at: DateTime.utc_now() |> DateTime.truncate(:second)
    }
  end

  defp extract_gpus(workers) do
    workers
    |> Enum.map(& &1.gpu)
    |> Enum.filter(&(is_binary(&1) and String.trim(&1) != ""))
    |> Enum.map(&String.trim/1)
    |> Enum.uniq()
    |> Enum.take(@max_gpus)
  end

  defp query_run_counts do
    Repo.one(
      from(r in AutoresearchRun,
        where: r.dry_run == false,
        select: %{
          queued_count: count(fragment("CASE WHEN ? = 'queued' THEN 1 END", r.status)),
          running_count: count(fragment("CASE WHEN ? = 'running' THEN 1 END", r.status)),
          completed_count: count(fragment("CASE WHEN ? = 'completed' THEN 1 END", r.status)),
          proved_count: count(fragment("CASE WHEN ? THEN 1 END", r.proved)),
          attempts_total: coalesce(sum(r.attempts), 0)
        }
      )
    )
  end

  defp query_pending_submissions do
    Repo.one(
      from(s in AutoresearchSubmission,
        where: s.status == "pending",
        select: count(s.id)
      )
    )
  end

  defp query_active_runs do
    from(r in AutoresearchRun,
      where: r.dry_run == false and r.status == "running",
      order_by: [desc: r.started_at, desc: r.inserted_at],
      limit: ^@max_active,
      select: %{
        id: r.id,
        status: r.status,
        problem: r.problem,
        preset: r.preset,
        attempts: r.attempts,
        started_at: r.started_at
      }
    )
    |> Repo.all()
  end

  defp query_queued_runs do
    from(r in AutoresearchRun,
      where: r.dry_run == false and r.status == "queued",
      order_by: [desc: r.priority, asc: r.inserted_at],
      limit: ^@max_queued,
      select: %{
        id: r.id,
        status: r.status,
        problem: r.problem,
        preset: r.preset,
        priority: r.priority,
        inserted_at: r.inserted_at
      }
    )
    |> Repo.all()
  end

  defp query_recent_proved do
    from(r in AutoresearchRun,
      where: r.dry_run == false and r.proved == true,
      order_by: [desc: r.finished_at, desc: r.inserted_at],
      limit: ^@max_proved,
      select: %{
        id: r.id,
        problem: r.problem,
        preset: r.preset,
        attempts: r.attempts,
        axioms: r.axioms,
        output_file: r.output_file,
        finished_at: r.finished_at
      }
    )
    |> Repo.all()
    |> Enum.map(fn row -> %{row | axioms: row.axioms || []} end)
  end
end
