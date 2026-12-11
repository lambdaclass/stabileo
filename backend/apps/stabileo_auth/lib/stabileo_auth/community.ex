defmodule StabileoAuth.Community do
  @moduledoc """
  Registered accounts and where they signed up from, in aggregate, for the public landing and
  /map. A city (`StabileoAuth.Geo.Cities`) is listed only once `@min_city` accounts are in it, so
  no public dot stands for one person. One process recomputes it, at most every
  `:community_ttl_ms` (15 s while the location database is still loading); readers take the last
  answer from ETS.
  """

  use GenServer

  import Ecto.Query

  alias StabileoAuth.Geo
  alias StabileoAuth.Geo.Cities
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.Account

  @min_city 3
  @max_cities 300
  @default_ttl_ms 600_000
  @loading_ttl_ms 15_000
  @table __MODULE__

  @type summary :: %{
          accounts: non_neg_integer(),
          located: non_neg_integer(),
          geo: :off | :loading | :ready,
          countries: [%{country: String.t(), count: pos_integer()}],
          cities: [
            %{
              city: String.t() | nil,
              country: String.t(),
              lat: float(),
              lon: float(),
              count: pos_integer()
            }
          ],
          growth: [%{date: String.t(), total: pos_integer()}],
          updated_at: DateTime.t()
        }

  def start_link(_opts), do: GenServer.start_link(__MODULE__, :ok, name: __MODULE__)

  @spec summary() :: summary()
  def summary do
    case fresh(System.monotonic_time(:millisecond)) do
      {:ok, value} -> value
      :stale -> GenServer.call(__MODULE__, :refresh, 30_000)
    end
  end

  @doc "How long, in seconds, a browser or proxy may keep the answer."
  def max_age(%{geo: :loading}), do: div(@loading_ttl_ms, 1000)
  def max_age(_summary), do: 300

  @impl true
  def init(:ok) do
    :ets.new(@table, [:named_table, :public, read_concurrency: true])
    {:ok, nil}
  end

  @impl true
  def handle_call(:refresh, _from, state) do
    now = System.monotonic_time(:millisecond)

    case fresh(now) do
      {:ok, value} ->
        {:reply, value, state}

      :stale ->
        value = compute()
        ttl = if value.geo == :loading, do: min(ttl(), @loading_ttl_ms), else: ttl()
        :ets.insert(@table, {:summary, now + ttl, value})
        {:reply, value, state}
    end
  end

  defp fresh(now) do
    case :ets.lookup(@table, :summary) do
      [{:summary, expires, value}] when expires > now -> {:ok, value}
      _ -> :stale
    end
  end

  defp compute do
    ips =
      Account
      |> where([a], a.is_active)
      |> select([a], coalesce(a.signup_ip, a.last_ip))
      |> Repo.all()

    daily_counts =
      Account
      |> where([a], a.is_active and not is_nil(a.inserted_at))
      |> select([a], {selected_as(fragment("CAST(? AS date)", a.inserted_at), :day), count(a.id)})
      |> group_by(selected_as(:day))
      |> Repo.all()
      |> Map.new()

    places = Geo.lookup_many(ips)
    located = ips |> Enum.map(&Map.get(places, &1)) |> Enum.reject(&is_nil/1)

    %{
      accounts: length(ips),
      located: length(located),
      geo: Geo.status(),
      countries:
        located
        |> Enum.frequencies_by(& &1.country)
        |> Enum.map(fn {country, count} -> %{country: country, count: count} end)
        |> Enum.sort_by(&{-&1.count, &1.country}),
      cities:
        located
        |> Cities.tally()
        |> Enum.filter(&(&1.count >= @min_city))
        |> Enum.map(&Map.delete(&1, :region))
        |> Enum.take(@max_cities),
      growth: build_growth_from_counts(daily_counts, Date.utc_today()),
      updated_at: DateTime.utc_now() |> DateTime.truncate(:second)
    }
  end

  @max_daily_points 400
  @exact_recent_days 35
  @min_growth_date ~D[2020-01-01]

  @doc false
  def build_growth(dates, today) do
    dates
    |> Enum.frequencies()
    |> build_growth_from_counts(today)
  end

  @doc false
  def build_growth_from_counts(counts, _today) when map_size(counts) == 0, do: []

  def build_growth_from_counts(counts, today) do
    floor_date =
      if Date.compare(@min_growth_date, today) == :gt, do: today, else: @min_growth_date

    clamped =
      Enum.reduce(counts, %{}, fn {day, n}, acc ->
        key =
          cond do
            Date.compare(day, today) == :gt -> today
            Date.compare(day, floor_date) == :lt -> floor_date
            true -> day
          end

        Map.update(acc, key, n, &(&1 + n))
      end)

    first = clamped |> Map.keys() |> Enum.min(Date)

    {points, _total} =
      Date.range(first, today)
      |> Enum.map_reduce(0, fn day, acc ->
        next = acc + Map.get(clamped, day, 0)
        {%{date: Date.to_iso8601(day), total: next}, next}
      end)

    if length(points) > @max_daily_points do
      downsample_preserving_recent(points)
    else
      points
    end
  end

  defp downsample_preserving_recent(points) do
    total_len = length(points)
    recent_start = max(0, total_len - @exact_recent_days)
    max_older = max(1, @max_daily_points - @exact_recent_days - 1)
    stride = max(7, ceil(recent_start / max_older))

    points
    |> Enum.with_index()
    |> Enum.filter(fn {_pt, idx} ->
      idx == 0 or idx >= recent_start or rem(idx, stride) == 0
    end)
    |> Enum.map(&elem(&1, 0))
  end

  defp ttl, do: Application.get_env(:stabileo_auth, :community_ttl_ms, @default_ttl_ms)
end
