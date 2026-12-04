defmodule StabileoAuth.Community do
  @moduledoc """
  Registered accounts and where they signed up from, in aggregate, for the public landing and
  /map. A city is listed only once `@min_city` accounts share a place, so no public dot stands for
  one person. One process recomputes it, at most every `:community_ttl_ms` (15 s while the location
  database is still loading); readers take the last answer from ETS.
  """

  use GenServer

  import Ecto.Query

  alias StabileoAuth.Geo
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
        |> Enum.filter(&(&1.lat && &1.lon))
        |> Enum.group_by(&{&1.country, &1.lat, &1.lon})
        |> Enum.filter(fn {_key, group} -> length(group) >= @min_city end)
        |> Enum.map(fn {{country, lat, lon}, group} ->
          %{country: country, city: city_name(group), lat: lat, lon: lon, count: length(group)}
        end)
        |> Enum.sort_by(&{-&1.count, &1.country, &1.city})
        |> Enum.take(@max_cities),
      updated_at: DateTime.utc_now() |> DateTime.truncate(:second)
    }
  end

  defp city_name(group) do
    group
    |> Enum.map(& &1.city)
    |> Enum.reject(&is_nil/1)
    |> Enum.frequencies()
    |> Enum.max_by(fn {name, n} -> {n, name} end, fn -> {nil, 0} end)
    |> elem(0)
  end

  defp ttl, do: Application.get_env(:stabileo_auth, :community_ttl_ms, @default_ttl_ms)
end
