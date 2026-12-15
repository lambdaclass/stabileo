defmodule StabileoAuth.Geo do
  @moduledoc """
  The approximate place of an IP address, read from an MMDB database held in memory: no address
  leaves the server. `config :stabileo_auth, :geoip` names the database (`StabileoAuth.Geo.Mmdb`);
  `config :stabileo_auth, :geo` swaps the lookup, as the tests do. The Falkland Islands (`FK` in the
  database) are reported as Argentina, `AR`, whichever lookup is used.
  """

  @type place :: %{
          country: String.t(),
          region: String.t() | nil,
          city: String.t() | nil,
          lat: float() | nil,
          lon: float() | nil
        }

  @callback lookup(String.t()) :: place() | nil
  @callback status() :: :off | :loading | :ready

  def lookup(ip) when is_binary(ip) and ip != "", do: ip |> impl().lookup() |> sovereign()
  def lookup(_ip), do: nil

  @doc "One lookup per distinct address."
  def lookup_many(ips) do
    ips
    |> Enum.filter(&(is_binary(&1) and &1 != ""))
    |> Enum.uniq()
    |> Map.new(&{&1, lookup(&1)})
  end

  def status, do: impl().status()

  def child_specs, do: StabileoAuth.Geo.Mmdb.child_specs()

  defp sovereign(%{country: "FK"} = place), do: %{place | country: "AR"}
  defp sovereign(place), do: place

  defp impl, do: Application.get_env(:stabileo_auth, :geo, StabileoAuth.Geo.Mmdb)
end
