defmodule StabileoAuth.CommunityTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoAuth.Community
  alias StabileoRepo.Factory

  setup do
    Application.put_env(:stabileo_auth, :geo, StabileoAuth.GeoStub)
    on_exit(fn -> Application.delete_env(:stabileo_auth, :geo) end)
    :ok
  end

  defp account(email, signup_ip, last_ip \\ nil, active \\ true) do
    Factory.insert(:account, email: email)
    |> Ecto.Changeset.change(signup_ip: signup_ip, last_ip: last_ip, is_active: active)
    |> Repo.update!()
  end

  test "counts the active accounts and places them by their sign-up address" do
    account("com-a@example.com", "203.0.113.7", "198.51.100.4")
    account("com-b@example.com", "203.0.113.8")
    account("com-c@example.com", "198.51.100.4")
    account("com-d@example.com", nil, "203.0.113.7")
    account("com-e@example.com", "192.0.2.1")
    account("com-f@example.com", nil)
    account("com-off@example.com", "203.0.113.7", nil, false)

    summary = Community.summary()

    assert summary.accounts == 6
    assert summary.located == 4
    assert summary.geo == :ready

    assert summary.countries == [
             %{country: "AR", count: 3},
             %{country: "US", count: 1}
           ]

    assert summary.cities == [
             %{country: "AR", city: "La Plata", lat: -34.91, lon: -57.95, count: 3}
           ]
  end

  test "counts an account in the Falkland Islands under Argentina" do
    account("com-fk@example.com", "203.0.113.10")
    account("com-ar@example.com", "203.0.113.7")

    assert Community.summary().countries == [%{country: "AR", count: 2}]
    assert StabileoAuth.Geo.lookup("203.0.113.10").country == "AR"
  end

  test "leaves out a city with fewer than three accounts" do
    account("com-g@example.com", "203.0.113.7")
    account("com-h@example.com", "203.0.113.8")

    summary = Community.summary()

    assert summary.countries == [%{country: "AR", count: 2}]
    assert summary.cities == []
  end

  test "keeps the figures for the configured period" do
    Application.put_env(:stabileo_auth, :community_ttl_ms, 60_000)

    on_exit(fn ->
      Application.put_env(:stabileo_auth, :community_ttl_ms, 0)
      :ets.delete(Community, :summary)
    end)

    account("com-i@example.com", "203.0.113.7")
    assert Community.summary().accounts == 1

    account("com-j@example.com", "203.0.113.7")
    assert Community.summary().accounts == 1

    :ets.delete(Community, :summary)
    assert Community.summary().accounts == 2
  end

  test "concurrent readers after expiry share one answer" do
    Application.put_env(:stabileo_auth, :community_ttl_ms, 60_000)

    on_exit(fn ->
      Application.put_env(:stabileo_auth, :community_ttl_ms, 0)
      :ets.delete(Community, :summary)
    end)

    :ets.delete(Community, :summary)
    account("com-k@example.com", "203.0.113.7")

    answers =
      1..8
      |> Enum.map(fn _ -> Task.async(&Community.summary/0) end)
      |> Enum.map(&Task.await/1)

    assert answers |> Enum.map(& &1.updated_at) |> Enum.uniq() |> length() == 1
    assert Enum.all?(answers, &(&1.accounts == 1))
  end

  test "browsers may keep a complete answer five minutes, one still loading places 15 s" do
    assert Community.max_age(%{geo: :ready}) == 300
    assert Community.max_age(%{geo: :off}) == 300
    assert Community.max_age(%{geo: :loading}) == 15
  end

  test "builds a cumulative daily growth series across active accounts and fills quiet days" do
    today = Date.utc_today()
    three_days_ago = Date.add(today, -3)
    one_day_ago = Date.add(today, -1)

    for {email, day, active} <- [
          {"grow-1@example.com", three_days_ago, true},
          {"grow-2@example.com", three_days_ago, true},
          {"grow-3@example.com", one_day_ago, true},
          {"grow-4@example.com", today, true},
          {"grow-off@example.com", three_days_ago, false}
        ] do
      ts = DateTime.new!(day, ~T[12:00:00], "Etc/UTC")

      Factory.insert(:account, email: email)
      |> Ecto.Changeset.change(inserted_at: ts, is_active: active)
      |> Repo.update!()
    end

    summary = Community.summary()

    assert summary.accounts == 4

    assert summary.growth == [
             %{date: Date.to_iso8601(three_days_ago), total: 2},
             %{date: Date.to_iso8601(Date.add(today, -2)), total: 2},
             %{date: Date.to_iso8601(one_day_ago), total: 3},
             %{date: Date.to_iso8601(today), total: 4}
           ]
  end

  test "build_growth returns empty for no accounts and downsamples spans over 400 days" do
    today = ~D[2026-12-07]
    assert Community.build_growth([], today) == []

    first = ~D[2025-01-01]
    points = Community.build_growth([first, ~D[2026-06-01], today], today)

    assert hd(points) == %{date: "2025-01-01", total: 1}
    assert List.last(points) == %{date: "2026-12-07", total: 3}
    # Preserves exact daily points for the last 35 days so 30d/7d deltas stay exact.
    assert Enum.any?(points, &(&1.date == "2026-11-07"))
    assert length(points) <= 160

    # Clamps future timestamps to today so windows never drift forward.
    clamped = Community.build_growth([~D[2026-12-05], ~D[2026-12-20]], today)
    assert List.last(clamped) == %{date: "2026-12-07", total: 2}

    # Clamps corrupt ancient timestamps and strictly enforces the 400-point budget over long spans.
    ancient = Community.build_growth([~D[1970-01-01], ~D[2026-12-07]], ~D[2035-12-07])
    assert hd(ancient) == %{date: "2020-01-01", total: 1}
    assert List.last(ancient) == %{date: "2035-12-07", total: 2}
    assert length(ancient) <= 400
  end
end
