defmodule StabileoMarketing.AcquisitionTest do
  use StabileoMarketing.ConnCase, async: true

  alias StabileoMarketing.{Acquisition, Days}
  alias StabileoRepo.Schemas.{AccountMilestone, SignupSource}

  defp signed_up(attrs, saved? \\ false) do
    account = Factory.insert(:account)
    Repo.insert!(struct(SignupSource, Map.merge(%{account_id: account.id, channel: "meta", paid: true}, attrs)))

    if saved?,
      do:
        Repo.insert!(%AccountMilestone{
          account_id: account.id,
          kind: "first_save",
          occurred_at: DateTime.utc_now() |> DateTime.truncate(:second)
        })

    account
  end

  defp in_country(account, country),
    do: account |> Ecto.Changeset.change(country: country, signup_ip: "192.0.2.1") |> Repo.update!()

  test "campaigns open into ad sets and ads, from the UTM tags, with accounts and saves" do
    signed_up(%{utm_campaign: "Launch", utm_term: "Students", utm_content: "Video A"}, true)
    signed_up(%{utm_campaign: "Launch", utm_term: "Students", utm_content: "Video B"})
    signed_up(%{utm_campaign: "Launch", utm_term: "Engineers", utm_content: "Carousel"}, true)
    signed_up(%{channel: "google", utm_campaign: "123", utm_term: "456", utm_content: "789"})

    today = Days.today()
    report = Acquisition.report(Date.range(Date.add(today, -6), today), today)

    launch = Enum.find(report.campaigns, &(&1.campaign == "Launch"))
    assert %{channel: "meta", accounts: 3, saved: 2} = launch
    assert [%{ad_set: "Students", accounts: 2, saved: 1} = students, %{ad_set: "Engineers", accounts: 1}] = launch.ad_sets
    assert Enum.sort(Enum.map(students.ads, &{&1.ad, &1.accounts, &1.saved})) == [{"Video A", 1, 1}, {"Video B", 1, 0}]

    assert %{channel: "google", ad_sets: [%{ad_set: "456", ads: [%{ad: "789"}]}]} =
             Enum.find(report.campaigns, &(&1.campaign == "123"))
  end

  test "countries split the accounts by channel and campaign, from the profile when the address has no place" do
    for {country, attrs} <- [
          {"IN", %{utm_campaign: "Activation EN"}},
          {"IN", %{utm_campaign: "Activation EN"}},
          {"IN", %{channel: "x", paid: false}},
          {"BR", %{utm_campaign: "Activation PT"}},
          {nil, %{channel: "direct", paid: nil}}
        ] do
      attrs |> signed_up() |> in_country(country)
    end

    today = Days.today()
    report = Acquisition.report(Date.range(Date.add(today, -6), today), today)

    assert [%{country: "IN", accounts: 3} = india, %{country: "BR", accounts: 1}, %{country: "unknown", accounts: 1}] =
             report.countries

    assert [%{channel: "meta", accounts: 2}, %{channel: "x", accounts: 1}] = india.channels
    assert [%{channel: "meta", campaign: "Activation EN", accounts: 2, activated: 0}] = india.campaigns
  end

  test "the accounts of the countries add up to the total, and no channel or campaign counts more than its country" do
    codes = [nil, "", "AR", "BR", "IN", "US", "DE", "MX", "PE", "CL", "CO", "EC", "TR", "FR", "IT"]
    channels = ~w(meta x google social search email referral direct tiktok)
    campaigns = [nil, "x-en", "Activation EN", "Activation ES", "L1", "L2", "L3", "L4"]
    :rand.seed(:exsss, {3, 0, 88})

    for _ <- 1..400 do
      account = signed_up(%{channel: Enum.random(channels), paid: Enum.random([true, false, nil]), utm_campaign: Enum.random(campaigns)})
      in_country(account, Enum.random(codes))

      if :rand.uniform(3) == 1,
        do:
          Repo.insert!(%AccountMilestone{
            account_id: account.id,
            kind: "activation",
            occurred_at: DateTime.utc_now() |> DateTime.truncate(:second)
          })
    end

    today = Days.today()
    report = Acquisition.report(Date.range(Date.add(today, -6), today), today)

    assert length(report.countries) in 10..20
    assert Enum.sum_by(report.countries, & &1.accounts) == report.totals.accounts
    assert Enum.sum_by(report.countries, & &1.activated) == report.totals.activated
    assert report.totals.activated > 0
    assert List.last(report.countries).country == "unknown"

    for country <- report.countries do
      assert country.activated <= country.accounts

      for tallies <- [country.channels, country.campaigns] do
        assert length(tallies) <= 5
        assert Enum.sum_by(tallies, & &1.accounts) <= country.accounts
        assert Enum.all?(tallies, &(&1.activated <= &1.accounts and &1.accounts > 0))
      end
    end
  end

  test "past twenty countries the ones with no place stay in the list, last, whatever they weigh" do
    codes = ~w(AR BR IN US DE MX PE CL CO EC TR FR IT ES PT GB CA AU NL PL JP KR VN)
    for country <- codes ++ ["AR", nil, nil, nil], do: in_country(signed_up(%{}), country)

    today = Days.today()
    report = Acquisition.report(Date.range(Date.add(today, -6), today), today)

    assert length(report.countries) == 20
    assert %{country: "AR", accounts: 2} = hd(report.countries)
    assert %{country: "unknown", accounts: 3} = List.last(report.countries)
  end

  test "a country counts a campaign once however its tag was typed, and leaves out the ones with no name" do
    for campaign <- ["Activation EN", "activation en ", " ", "", nil], do: in_country(signed_up(%{utm_campaign: campaign}), "IN")
    in_country(signed_up(%{channel: "x", utm_campaign: "Activation EN"}), "IN")

    today = Days.today()
    assert [india] = Acquisition.report(Date.range(Date.add(today, -6), today), today).countries
    assert [%{channel: "meta", accounts: 2}, %{channel: "x", accounts: 1}] = india.campaigns
    assert india.accounts == 6
  end

  test "an account counts for coming back only once its seven days have all ended" do
    signed_up(%{})
    today = Days.today()
    range = Date.range(today, today)

    assert Acquisition.report(range, Date.add(today, 7)).totals.return_eligible == 0
    assert Acquisition.report(range, Date.add(today, 8)).totals.return_eligible == 1
  end

  test "days are Buenos Aires days" do
    assert Days.local_date(~U[2026-11-05 02:59:59Z]) == ~D[2026-11-04]
    assert Days.local_date(~U[2026-11-05 03:00:00Z]) == ~D[2026-11-05]
    assert Days.utc_bounds(Date.range(~D[2026-11-05], ~D[2026-11-05])) == {~U[2026-11-05 03:00:00Z], ~U[2026-11-06 03:00:00Z]}
  end
end
