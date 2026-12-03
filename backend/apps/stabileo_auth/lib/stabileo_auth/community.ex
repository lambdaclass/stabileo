defmodule StabileoAuth.Community do
  @moduledoc """
  Registered accounts and where they signed up from, in aggregate, for the public landing and
  /map. A city is listed only once `@min_city` accounts share it, so no public dot stands for one
  person. Cached for `:community_ttl_ms` (15 s while the location database is still loading).
  """

  import Ecto.Query

  alias StabileoAuth.Geo
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.Account

  @min_city 3
  @max_cities 300
  @default_ttl_ms 600_000
  @key {__MODULE__, :summary}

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

  @spec summary() :: summary()
  def summary do
    now = System.monotonic_time(:millisecond)

    case :persistent_term.get(@key, nil) do
      {expires, value} when expires > now ->
        value

      _ ->
        value = compute()
        ttl = if value.geo == :loading, do: min(ttl(), 15_000), else: ttl()
        if ttl > 0, do: :persistent_term.put(@key, {now + ttl, value})
        value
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
        |> Enum.group_by(&{&1.country, &1.city, &1.lat, &1.lon})
        |> Enum.filter(fn {_key, group} -> length(group) >= @min_city end)
        |> Enum.map(fn {{country, city, lat, lon}, group} ->
          %{country: country, city: city, lat: lat, lon: lon, count: length(group)}
        end)
        |> Enum.sort_by(&{-&1.count, &1.country, &1.city})
        |> Enum.take(@max_cities),
      updated_at: DateTime.utc_now() |> DateTime.truncate(:second)
    }
  end

  defp ttl, do: Application.get_env(:stabileo_auth, :community_ttl_ms, @default_ttl_ms)
end
