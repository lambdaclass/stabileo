defmodule StabileoAuth.GeoStub do
  @moduledoc "Stands in for the MMDB database: two documentation addresses with a place, any other none."

  @behaviour StabileoAuth.Geo

  @impl true
  def lookup("203.0.113.7"),
    do: %{country: "AR", region: "Buenos Aires", city: "La Plata", lat: -34.92, lon: -57.95}

  def lookup("203.0.113.8"),
    do: %{country: "AR", region: "Buenos Aires", city: "La Plata", lat: -34.92, lon: -57.95}

  def lookup("198.51.100.4"), do: %{country: "US", region: nil, city: nil, lat: nil, lon: nil}
  def lookup(_ip), do: nil

  @impl true
  def status, do: :ready

  def use_in(context) do
    Application.put_env(:stabileo_auth, :geo, __MODULE__)
    ExUnit.Callbacks.on_exit(fn -> Application.delete_env(:stabileo_auth, :geo) end)
    context
  end
end
