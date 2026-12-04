defmodule StabileoAuth.Geo.Cities do
  @moduledoc """
  Counts places by city for the admin map and the public one, so that one city is one row and one
  dot. A district the database adds in parentheses joins its city ("Navi Mumbai (Ghansoli)" is
  Navi Mumbai), and a few regions that are a single city stand for it (Hong Kong, Istanbul, Mexico
  City…). The City of Buenos Aires is one city (a place named Buenos Aires outside its region
  counts there only within `@caba_km` of it), and the localities of the 40 partidos around it
  count under their partido: Olivos under Vicente López, Valentín Alsina under Lanús. The partidos
  and their localities come from Georef (`priv/geo/amba.json`, written by `scripts/geo-amba.py`).
  A listed name counts only within `@named_km` of that locality, so a namesake elsewhere in the
  province keeps its own name; a name the list lacks takes the partido of the nearest listed
  locality within `@nearby_km`. Every city sits at the coordinates most of its places give, or at
  its partido's seat.
  """

  alias StabileoAuth.Geo.Name

  @amba Path.expand("../../../priv/geo/amba.json", __DIR__)
  @external_resource @amba
  %{"partidos" => partidos, "places" => places} = @amba |> File.read!() |> Jason.decode!()

  @partidos Map.new(partidos, fn {name, [lat, lon]} -> {name, {lat, lon}} end)
  @localities Enum.map(places, fn [name, partido, lat, lon] ->
                {name |> Name.plain() |> Name.key(), partido, lat, lon}
              end)
  @by_name Enum.group_by(@localities, &elem(&1, 0))
  @nearby_km 4.0
  @named_km 25.0

  @caba "Ciudad Autónoma de Buenos Aires"
  @caba_at {-34.61, -58.44}
  @caba_km 15.0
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
    |> Map.update(:city, nil, &Name.plain/1)
    |> Map.update(:region, nil, &Name.plain/1)
    |> settle()
  end

  @doc """
  The places with coordinates, counted by city and most counted first. Each city carries the
  spelling and the coordinates most of its places give.
  """
  def tally(places) do
    located = Enum.filter(places, &(&1.lat && &1.lon))
    known = located |> Enum.uniq() |> Map.new(&{&1, place(&1)})
    settled = Enum.map(located, &Map.fetch!(known, &1))

    regions = usual_regions(settled)

    settled
    |> Enum.group_by(&group_key(&1, regions))
    |> Enum.map(fn {_key, group} -> summary(group) end)
    |> Enum.sort_by(&{-&1.count, &1.country, &1.city})
  end

  defp settle(%{country: "AR"} = place) do
    cond do
      caba?(place) ->
        at(%{place | city: @caba, region: nil}, @caba_at)

      Name.key(place.region) in [nil, "buenos aires"] ->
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

  defp caba?(place) do
    Name.key(place.region) in @caba_regions or
      (Name.key(place.city) in @caba_names and within_caba?(place))
  end

  defp within_caba?(%{lat: lat, lon: lon} = place) when is_number(lat) and is_number(lon) do
    {caba_lat, caba_lon} = @caba_at
    km({nil, nil, caba_lat, caba_lon}, place) <= @caba_km
  end

  defp within_caba?(_place), do: true

  defp at(place, {lat, lon}), do: %{place | lat: lat, lon: lon}

  defp partido(place) do
    case Map.get(@by_name, Name.key(place.city), []) do
      [] -> nearby(@localities, place, @nearby_km)
      named -> named_partido(named, place) || nearby(@localities, place, @nearby_km)
    end
  end

  defp named_partido(named, %{lat: lat, lon: lon} = place) when is_number(lat) and is_number(lon),
    do: nearby(named, place, @named_km)

  defp named_partido([{_, partido, _, _} | _], place),
    do: if(Name.key(place.region) == "buenos aires", do: partido)

  defp nearby(localities, %{lat: lat, lon: lon} = place, limit)
       when is_number(lat) and is_number(lon) do
    locality = Enum.min_by(localities, &km(&1, place))
    if km(locality, place) <= limit, do: elem(locality, 1)
  end

  defp nearby(_localities, _place, _limit), do: nil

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
    {lat, lon} = group |> Enum.map(&{&1.lat, &1.lon}) |> most_common()

    %{
      country: first.country,
      region: group |> Enum.map(& &1.region) |> most_common(),
      city: group |> Enum.map(& &1.city) |> most_common(),
      lat: lat,
      lon: lon,
      count: length(group)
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
