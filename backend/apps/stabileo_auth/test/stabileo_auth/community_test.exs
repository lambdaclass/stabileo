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
             %{country: "AR", city: "La Plata", lat: -34.92, lon: -57.95, count: 3}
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
end
