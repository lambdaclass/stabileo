defmodule StabileoAuth.Geo.Cities do
  @moduledoc """
  Counts places by city for the admin map and the public one, so that one city is one row and one
  dot. A district the database adds in parentheses joins its city ("Navi Mumbai (Ghansoli)" is
  Navi Mumbai), and a few regions that are a single city stand for it (Hong Kong, Istanbul, Mexico
  City…). The City of Buenos Aires is one city, and the localities of the 40 partidos around it
  count under their partido: Olivos under Vicente López, Valentín Alsina under Lanús. The partidos
  and their localities come from Georef (`priv/geo/amba.json`, written by `scripts/geo-amba.py`).
  A name the list lacks takes the partido of the nearest listed locality, if one is close enough.
  """

  alias StabileoAuth.Geo.Name

  @amba Path.expand("../../../priv/geo/amba.json", __DIR__)
  @external_resource @amba
  %{"partidos" => partidos, "places" => places} = @amba |> File.read!() |> Jason.decode!()

  @partidos Map.new(partidos, fn {name, [lat, lon]} -> {name, {lat, lon}} end)
  @localities Enum.map(places, fn [name, partido, lat, lon] ->
                {Name.key(name), partido, lat, lon}
              end)
  @by_name Enum.group_by(@localities, &elem(&1, 0))
  @nearby_km 4.0

  @caba "Ciudad Autónoma de Buenos Aires"
  @caba_at {-34.61, -58.44}
  @caba_regions [
    "buenos aires f d",
    "ciudad autonoma de buenos aires",
    "autonomous city of buenos aires"
  ]
  @caba_names [
    "buenos aires",
    "ciudad autonoma de buenos aires",
    "autonomous city of buenos aires"
  ]

  @whole %{"HK" => "Hong Kong", "SG" => "Singapore", "MO" => "Macau"}
  @metros %{
    {"AE", "dubai"} => "Dubai",
    {"AT", "vienna"} => "Vienna",
    {"CO", "bogota d c"} => "Bogotá",
    {"CZ", "prague"} => "Prague",
    {"DE", "berlin"} => "Berlin",
    {"DE", "hamburg"} => "Hamburg",
    {"EG", "cairo"} => "Cairo",
    {"IN", "delhi"} => "Delhi",
    {"KE", "nairobi county"} => "Nairobi",
    {"KR", "seoul"} => "Seoul",
    {"MX", "mexico city"} => "Mexico City",
    {"MZ", "maputo city"} => "Maputo",
    {"PE", "lima province"} => "Lima",
    {"RO", "bucharest"} => "Bucharest",
    {"RU", "moscow"} => "Moscow",
    {"RU", "st petersburg"} => "Saint Petersburg",
    {"TH", "bangkok"} => "Bangkok",
    {"TR", "istanbul"} => "Istanbul",
    {"UY", "montevideo department"} => "Montevideo",
    {"VN", "hanoi"} => "Hanoi",
    {"VN", "ho chi minh city"} => "Ho Chi Minh City"
  }

  @doc "The place under the city it is counted in."
  def place(place) do
    place
    |> Map.update(:city, nil, &plain/1)
    |> Map.update(:region, nil, &plain/1)
    |> settle()
  end

  @doc """
  The places with coordinates, counted by city and most counted first. Each city carries the
  spelling most of its places give and the mean of their coordinates.
  """
  def tally(places) do
    settled =
      places
      |> Enum.filter(&(&1.lat && &1.lon))
      |> Enum.map(&place/1)

    regions = usual_regions(settled)

    settled
    |> Enum.group_by(&group_key(&1, regions))
    |> Enum.map(fn {_key, group} -> summary(group) end)
    |> Enum.sort_by(&{-&1.count, &1.country, &1.city})
  end

  defp plain(nil), do: nil

  defp plain(name) do
    case name |> String.replace(~r/\s*\([^)]*\)\s*$/u, "") |> String.trim() do
      "" -> nil
      plain -> plain
    end
  end

  defp settle(%{country: "AR"} = place) do
    cond do
      Name.key(place.region) in @caba_regions or Name.key(place.city) in @caba_names ->
        at(%{place | city: @caba, region: nil}, @caba_at)

      Name.key(place.region) == "buenos aires" ->
        case partido(place) do
          nil -> place
          name -> at(%{place | city: name}, Map.fetch!(@partidos, name))
        end

      true ->
        place
    end
  end

  defp settle(%{country: country} = place) when is_map_key(@whole, country),
    do: %{place | city: Map.fetch!(@whole, country), region: nil}

  defp settle(place) do
    case Map.fetch(@metros, {place.country, Name.key(place.region)}) do
      {:ok, city} -> %{place | city: city}
      :error -> place
    end
  end

  defp at(place, {lat, lon}), do: %{place | lat: lat, lon: lon}

  defp partido(place) do
    case Map.get(@by_name, Name.key(place.city), []) do
      [] -> nearby(place)
      [{_, partido, _, _}] -> partido
      named -> named |> nearest(place) |> elem(1)
    end
  end

  defp nearby(%{lat: lat, lon: lon} = place) when is_number(lat) and is_number(lon) do
    locality = nearest(@localities, place)
    if km(locality, place) <= @nearby_km, do: elem(locality, 1)
  end

  defp nearby(_place), do: nil

  defp nearest([first | _] = localities, %{lat: lat, lon: lon} = place)
       when is_number(lat) and is_number(lon),
       do: Enum.min_by(localities, &km(&1, place), fn -> first end)

  defp nearest([first | _], _place), do: first

  defp km({_, _, lat, lon}, place) do
    dy = (lat - place.lat) * 110.57
    dx = (lon - place.lon) * 111.32 * :math.cos(place.lat * :math.pi() / 180)
    :math.sqrt(dx * dx + dy * dy)
  end

  defp usual_regions(places) do
    places
    |> Enum.filter(&(&1.city && &1.region))
    |> Enum.group_by(&{&1.country, Name.key(&1.city)}, &Name.key(&1.region))
    |> Map.new(fn {key, regions} -> {key, most_common(regions)} end)
  end

  defp group_key(%{city: nil} = place, _regions), do: {place.country, nil, {place.lat, place.lon}}

  defp group_key(place, regions) do
    city = Name.key(place.city)
    region = Name.key(place.region) || Map.get(regions, {place.country, city})
    {place.country, region, city}
  end

  defp summary([first | _] = group) do
    count = length(group)

    %{
      country: first.country,
      region: group |> Enum.map(& &1.region) |> most_common(),
      city: group |> Enum.map(& &1.city) |> most_common(),
      lat: Float.round(Enum.sum_by(group, & &1.lat) / count, 2),
      lon: Float.round(Enum.sum_by(group, & &1.lon) / count, 2),
      count: count
    }
  end

  defp most_common(values) do
    values
    |> Enum.reject(&is_nil/1)
    |> Enum.frequencies()
    |> Enum.max_by(fn {value, n} -> {n, value} end, fn -> {nil, 0} end)
    |> elem(0)
  end
end
