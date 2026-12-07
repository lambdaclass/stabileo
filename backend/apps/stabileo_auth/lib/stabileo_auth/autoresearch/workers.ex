defmodule StabileoAuth.Autoresearch.Workers do
  @moduledoc """
  Lightweight in-memory presence registry for Autoresearch worker daemons
  polling `/api/v1/autoresearch/worker/claim` and sending heartbeats.
  """

  use GenServer

  @table :stabileo_autoresearch_workers
  @max_entries 200
  @online_seconds 90
  @recent_seconds 300
  @stale_prune_seconds 86_400

  def start_link(_opts) do
    GenServer.start_link(__MODULE__, :ok, name: __MODULE__)
  end

  @impl true
  def init(:ok) do
    :ets.new(@table, [:named_table, :public, :set, read_concurrency: true])
    {:ok, %{}}
  end

  @doc "Record or refresh a worker's presence and capabilities."
  def touch(worker_id, attrs \\ %{}) when is_binary(worker_id) and is_map(attrs) do
    if :ets.whereis(@table) != :undefined do
      now = DateTime.utc_now() |> DateTime.truncate(:second)
      id = normalize_worker_id(worker_id)
      entry = merge_entry(id, lookup_entry(id), attrs, now)
      maybe_prune(now)
      :ets.insert(@table, {id, entry})
    end

    :ok
  end

  @doc "Return workers seen within `window_seconds`, tagged `online` or `stale`."
  def list_recent(window_seconds \\ @recent_seconds) do
    if :ets.whereis(@table) == :undefined do
      []
    else
      now = DateTime.utc_now()
      cutoff = DateTime.add(now, -window_seconds, :second)

      @table
      |> :ets.tab2list()
      |> Enum.map(&elem(&1, 1))
      |> Enum.filter(&(DateTime.compare(&1.last_seen_at, cutoff) != :lt))
      |> Enum.map(&format_presence(&1, now))
      |> Enum.sort_by(&sort_key/1)
    end
  end

  @doc false
  def reset do
    if :ets.whereis(@table) != :undefined, do: :ets.delete_all_objects(@table)
    :ok
  end

  defp normalize_worker_id(worker_id) do
    case worker_id |> String.trim() |> String.slice(0, 120) do
      "" -> "worker"
      trimmed -> trimmed
    end
  end

  defp lookup_entry(id) do
    case :ets.lookup(@table, id) do
      [{^id, entry}] -> entry
      _ -> %{}
    end
  end

  defp merge_entry(id, existing, attrs, now) do
    %{
      worker_id: id,
      providers: pick_providers(attrs, existing),
      gpu: pick_gpu(attrs, existing),
      max_workers: pick_max_workers(attrs, existing),
      active_run_id: pick_active_run_id(attrs, existing),
      claims_count: Map.get(existing, :claims_count, 0) + claim_increment(attrs),
      last_seen_at: now
    }
  end

  defp pick_providers(%{providers: list}, _existing) when is_list(list) and list != [], do: list
  defp pick_providers(_attrs, existing), do: Map.get(existing, :providers, [])

  defp pick_gpu(%{gpu: val}, _existing) when is_binary(val),
    do: val |> String.trim() |> String.slice(0, 100)

  defp pick_gpu(_attrs, existing), do: Map.get(existing, :gpu, "")

  defp pick_max_workers(%{max_workers: n}, _existing) when is_integer(n) and n in 1..16, do: n
  defp pick_max_workers(_attrs, existing), do: Map.get(existing, :max_workers, 1)

  defp pick_active_run_id(%{active_run_id: id}, _existing), do: id
  defp pick_active_run_id(_attrs, existing), do: Map.get(existing, :active_run_id)

  defp claim_increment(%{claimed: true}), do: 1
  defp claim_increment(_), do: 0

  defp format_presence(entry, now) do
    age_s = max(0, DateTime.diff(now, entry.last_seen_at, :second))
    status = if age_s <= @online_seconds, do: "online", else: "stale"

    %{
      worker_id: entry.worker_id,
      status: status,
      providers: entry.providers,
      gpu: entry.gpu,
      max_workers: entry.max_workers,
      active_run_id: entry.active_run_id,
      claims_count: entry.claims_count,
      last_seen_at: entry.last_seen_at,
      age_seconds: age_s
    }
  end

  defp sort_key(%{status: "online", age_seconds: age, worker_id: id}), do: {0, age, id}
  defp sort_key(%{age_seconds: age, worker_id: id}), do: {1, age, id}

  defp maybe_prune(now) do
    if :ets.info(@table, :size) >= @max_entries do
      cutoff = DateTime.add(now, -@stale_prune_seconds, :second)

      for {id, entry} <- :ets.tab2list(@table),
          DateTime.compare(entry.last_seen_at, cutoff) == :lt do
        :ets.delete(@table, id)
      end
    end
  end
end
