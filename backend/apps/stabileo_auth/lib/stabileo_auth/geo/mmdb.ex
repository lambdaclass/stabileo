defmodule StabileoAuth.Geo.Mmdb do
  @moduledoc """
  `StabileoAuth.Geo` over `locus`. `config :stabileo_auth, :geoip` is `"dbip-city-lite"` or
  `"dbip-country-lite"` (DB-IP's free monthly editions, `StabileoAuth.Geo.DbIp`), an URL or a path
  to an `.mmdb` (gzipped or not), or nil for none. The database is downloaded at boot and checked
  daily; nothing is written to disk, since the release runs on a read-only file system.
  """

  @behaviour StabileoAuth.Geo

  @db :stabileo_geoip
  @day_ms 86_400_000

  def child_specs do
    case origin(Application.get_env(:stabileo_auth, :geoip)) do
      nil -> []
      origin -> [:locus.loader_child_spec(@db, origin, [:no_cache, {:update_period, @day_ms}])]
    end
  end

  defp origin(edition) when edition in ["dbip-city-lite", "dbip-country-lite"],
    do: {:custom_fetcher, StabileoAuth.Geo.DbIp, edition}

  defp origin(source) when is_binary(source) and source != "", do: source
  defp origin(_none), do: nil

  @impl true
  def status do
    case :locus.get_info(@db) do
      {:ok, _info} -> :ready
      {:error, :database_not_loaded} -> :loading
      {:error, _unknown} -> :off
    end
  end

  @impl true
  def lookup(ip) do
    case :locus.lookup(@db, ip) do
      {:ok, entry} -> place(entry)
      _not_found_or_not_loaded -> nil
    end
  end

  defp place(%{"country" => %{"iso_code" => country}} = entry) when is_binary(country) do
    location = entry["location"] || %{}

    %{
      country: country,
      region: entry |> Map.get("subdivisions", []) |> List.first() |> name(),
      city: name(entry["city"]),
      lat: coordinate(location["latitude"]),
      lon: coordinate(location["longitude"])
    }
  end

  defp place(_entry), do: nil

  defp name(%{"names" => %{"en" => name}}) when is_binary(name), do: name
  defp name(_), do: nil

  defp coordinate(value) when is_number(value), do: Float.round(value * 1.0, 2)
  defp coordinate(_), do: nil
end
