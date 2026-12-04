defmodule StabileoAuth.Geo.CitiesTest do
  use ExUnit.Case, async: true

  alias StabileoAuth.Geo.Cities

  defp at(city, region, country \\ "AR", lat \\ -34.6, lon \\ -58.4),
    do: %{country: country, region: region, city: city, lat: lat, lon: lon}

  defp rows(places), do: places |> Cities.tally() |> Enum.map(&{&1.city, &1.count})

  test "the City of Buenos Aires is one city, with or without a neighbourhood" do
    places = [
      at("Buenos Aires", "Buenos Aires F.D.", "AR", -34.61, -58.38),
      at("Buenos Aires", "Buenos Aires F.D.", "AR", -34.59, -58.4),
      at("Buenos Aires (Palermo)", "Buenos Aires F.D."),
      at("Buenos Aires (Villa Crespo)", "Buenos Aires F.D."),
      at("Buenos Aires", "Buenos Aires")
    ]

    assert [
             %{
               city: "Ciudad Autónoma de Buenos Aires",
               region: nil,
               count: 5,
               lat: -34.61,
               lon: -58.44
             }
           ] =
             Cities.tally(places)
  end

  test "the localities around the City count under their partido" do
    places = [
      at("Olivos", "Buenos Aires", "AR", -34.51, -58.48),
      at("Florida", "Buenos Aires", "AR", -34.53, -58.49),
      at("Valentín Alsina", "Buenos Aires", "AR", -34.67, -58.41),
      at("Monte Chingolo", "Buenos Aires", "AR", -34.73, -58.35),
      at("Ciudad del Libertador General San Martin", "Buenos Aires", "AR", -34.58, -58.54),
      at("Rincón de Milberg", "Buenos Aires", "AR", -34.41, -58.6),
      at("Tigre", "Buenos Aires", "AR", -34.43, -58.58),
      at("Santos Lugares", "Buenos Aires", "AR", -34.6, -58.54),
      at("Máximo Paz", "Buenos Aires", "AR", -34.94, -58.62),
      at("San Antonio de Padua", "Buenos Aires", "AR", -34.66, -58.7),
      at("City Bell", "Buenos Aires", "AR", -34.87, -58.05)
    ]

    assert rows(places) == [
             {"Lanús", 2},
             {"Tigre", 2},
             {"Vicente López", 2},
             {"Cañuelas", 1},
             {"General San Martín", 1},
             {"La Plata", 1},
             {"Merlo", 1},
             {"Tres de Febrero", 1}
           ]

    assert %{region: "Buenos Aires", lat: -34.51, lon: -58.49} =
             Cities.place(at("Olivos", "Buenos Aires", "AR", -34.51, -58.48))
  end

  test "a locality two partidos share goes to the nearer one, and one the list lacks to the nearest locality" do
    assert Cities.place(at("Villa Adelina", "Buenos Aires", "AR", -34.52, -58.55)).city ==
             "San Isidro"

    assert Cities.place(at("Villa Adelina", "Buenos Aires", "AR", -34.53, -58.53)).city ==
             "Vicente López"

    assert Cities.place(at("Don Torcuato", "Buenos Aires", "AR", -34.49, -58.62)).city == "Tigre"
    assert Cities.place(at("Somewhere", "Buenos Aires", "AR", -36.0, -60.0)).city == "Somewhere"
  end

  test "a place named Buenos Aires counts as the City only near it" do
    assert Cities.place(at("Buenos Aires", "Buenos Aires", "AR", -34.6, -58.45)).city ==
             "Ciudad Autónoma de Buenos Aires"

    assert Cities.place(at("Buenos Aires", "Buenos Aires", "AR", -34.42, -58.58)).city == "Tigre"

    assert Cities.place(at("Buenos Aires", "Buenos Aires", "AR", -38.0, -57.55)).city ==
             "Buenos Aires"

    assert Cities.place(at("Buenos Aires", "Buenos Aires F.D.", "AR", -38.0, -57.55)).city ==
             "Ciudad Autónoma de Buenos Aires"
  end

  test "a namesake far from the listed locality keeps its name, and a place without a region near the City still finds its partido" do
    assert Cities.place(at("San José", "Buenos Aires", "AR", -37.5, -61.9)).city == "San José"
    assert Cities.place(at("Olivos", nil, "AR", -34.51, -58.49)).city == "Vicente López"
    assert Cities.place(at("Olivos", nil, "AR", -31.4, -64.18)).city == "Olivos"
  end

  test "a name that is not valid UTF-8 counts as no name" do
    assert [%{city: nil, count: 1}] =
             Cities.tally([at(<<0xFF, 0xFE>>, <<0xC3>>, "BR", -23.55, -46.63)])
  end

  test "the rest of the province and the country keep their cities" do
    assert Cities.place(at("Mar del Plata", "Buenos Aires", "AR", -38.0, -57.55)).city ==
             "Mar del Plata"

    assert Cities.place(at("Córdoba", "Cordoba", "AR", -31.4, -64.18)).city == "Córdoba"
  end

  test "a district in parentheses joins its city, and a place without a region joins the usual one" do
    places = [
      at("Navi Mumbai (Ghansoli)", "Maharashtra", "IN", 19.12, 73.0),
      at("Navi Mumbai (Reliance Corporate Park)", "Maharashtra", "IN", 19.1, 73.02),
      at("Navi Mumbai", "Maharashtra", "IN", 19.12, 73.0),
      at("Madrid", "Madrid", "ES", 40.42, -3.7),
      at("Madrid", nil, "ES", 40.4, -3.68)
    ]

    assert [
             %{city: "Navi Mumbai", region: "Maharashtra", count: 3, lat: 19.12, lon: 73.0},
             %{city: "Madrid", region: "Madrid", count: 2}
           ] = Cities.tally(places)
  end

  test "a region that is one city stands for it" do
    assert rows([
             at("Coyoacán", "Mexico City", "MX", 19.35, -99.16),
             at("Mexico City", "Mexico City", "MX", 19.43, -99.13),
             at("Kwun Tong", "Kwun Tong District", "HK", 22.31, 114.22),
             at("Mong Kok", "Yau Tsim Mong District", "HK", 22.32, 114.17),
             at("Beyoğlu", "Istanbul", "TR", 41.03, 28.98)
           ]) == [{"Hong Kong", 2}, {"Mexico City", 2}, {"Istanbul", 1}]
  end

  test "places without coordinates are left out and places without a city stay apart" do
    places = [
      at("Lima", "Lima Province", "PE", nil, nil),
      at(nil, nil, "US", 38.0, -97.0),
      at(nil, nil, "US", 37.75, -97.82)
    ]

    assert [%{city: nil, count: 1}, %{city: nil, count: 1}] = Cities.tally(places)
  end
end
