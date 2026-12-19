defmodule StabileoMarketing.SpendTest do
  use StabileoMarketing.ConnCase, async: false

  alias StabileoMarketing.{Acquisition, Days, Spend, SpendCsv}
  alias StabileoMarketing.Workers.MetaSpendSync
  alias StabileoRepo.Schemas.{AdSpend, SignupSource}
  alias StabileoRepo.SystemSettings

  defp line(attrs) do
    Map.merge(
      %{source: "manual", channel: "meta", campaign: "Launch", day_from: Days.today(), day_to: Days.today(), amount: Decimal.new("10.00"), currency: "USD"},
      attrs
    )
  end

  describe "in_window/1" do
    test "a line counts in proportion to the days it shares with the window" do
      today = Days.today()
      {:ok, 1} = Spend.upsert_lines([line(%{day_from: Date.add(today, -9), day_to: today, amount: Decimal.new("100.00")})])

      [%{amount: amount}] = Spend.in_window(Date.range(Date.add(today, -1), today))
      assert Decimal.equal?(amount, Decimal.new("20"))

      assert Spend.in_window(Date.range(Date.add(today, -30), Date.add(today, -20))) == []
    end

    test "writing a line again replaces its amount" do
      {:ok, 1} = Spend.upsert_lines([line(%{amount: Decimal.new("10.00")})])
      {:ok, 1} = Spend.upsert_lines([line(%{amount: Decimal.new("12.00")})])

      assert [%AdSpend{amount: amount}] = Repo.all(AdSpend)
      assert Decimal.equal?(amount, Decimal.new("12.00"))
    end

    test "a campaign's day counts once: the platform's figures, then an import, then what was typed" do
      today = Days.today()
      yesterday = Date.add(today, -1)

      {:ok, 5} =
        Spend.upsert_lines([
          line(%{source: "meta_api", campaign: "Launch", ad: "Video A", ad_external_id: "a1", amount: Decimal.new("7.00")}),
          line(%{source: "import", campaign: "launch", amount: Decimal.new("9.00")}),
          line(%{source: "import", campaign: "Launch", day_from: yesterday, day_to: yesterday, amount: Decimal.new("5.00")}),
          line(%{source: "manual", campaign: "Launch", day_from: Date.add(today, -9), day_to: today, amount: Decimal.new("100.00")}),
          line(%{source: "manual", campaign: "Other", amount: Decimal.new("3.00")})
        ])

      counted =
        Date.range(Date.add(today, -9), today)
        |> Spend.in_window()
        |> Enum.map(&{&1.campaign, &1.ad, Decimal.to_string(Decimal.round(&1.amount, 2))})
        |> Enum.sort()

      assert counted == [{"Launch", "", "5.00"}, {"Launch", "", "80.00"}, {"Launch", "Video A", "7.00"}, {"Other", "", "3.00"}]
    end
  end

  describe "replace_window/4" do
    defp synced(attrs), do: line(Map.merge(%{campaign_external_id: "c1", ad_set_external_id: "s1", ad_external_id: "a1", ad_set: "Students", ad: "Video A"}, attrs))

    defp stored do
      Repo.all(AdSpend) |> Enum.map(&{&1.source, &1.campaign, &1.ad, Date.to_iso8601(&1.day_from), Decimal.to_string(&1.amount)}) |> Enum.sort()
    end

    test "leaves only what was read for the window, and nothing outside it or from another source changes" do
      today = Date.to_iso8601(Days.today())
      before_day = Date.add(Days.today(), -5)
      before = Date.to_iso8601(before_day)

      {:ok, 4} =
        Spend.upsert_lines([
          synced(%{source: "meta_api", amount: Decimal.new("10.00")}),
          synced(%{source: "meta_api", ad: "Video B", ad_external_id: "a2", amount: Decimal.new("4.00")}),
          synced(%{source: "meta_api", day_from: before_day, day_to: before_day, amount: Decimal.new("6.00")}),
          line(%{source: "manual", amount: Decimal.new("1.00")})
        ])

      assert {:ok, 1} = Spend.replace_window("meta_api", "meta", Date.range(Date.add(Days.today(), -1), Days.today()), [synced(%{amount: Decimal.new("11.00")})])

      assert stored() == [
               {"manual", "Launch", "", today, "1.00"},
               {"meta_api", "Launch", "Video A", before, "6.00"},
               {"meta_api", "Launch", "Video A", today, "11.00"}
             ]
    end

    test "two ads with the same names are two lines, and a rename leaves the older lines under the name sign-ups carry" do
      today = Date.to_iso8601(Days.today())
      before_day = Date.add(Days.today(), -5)
      before = Date.to_iso8601(before_day)
      {:ok, 1} = Spend.upsert_lines([synced(%{source: "meta_api", day_from: before_day, day_to: before_day, amount: Decimal.new("6.00")})])

      assert {:ok, 2} =
               Spend.replace_window("meta_api", "meta", Date.range(Days.today(), Days.today()), [
                 synced(%{campaign: "Launch 2027", ad: "Video", amount: Decimal.new("2.00")}),
                 synced(%{campaign: "Launch 2027", ad: "Video", ad_external_id: "a2", amount: Decimal.new("3.00")})
               ])

      assert stored() == [
               {"meta_api", "Launch", "Video A", before, "6.00"},
               {"meta_api", "Launch 2027", "Video", today, "2.00"},
               {"meta_api", "Launch 2027", "Video", today, "3.00"}
             ]
    end

    test "a refused line leaves the window as it was" do
      today = Date.to_iso8601(Days.today())
      {:ok, 1} = Spend.upsert_lines([synced(%{source: "meta_api", amount: Decimal.new("10.00")})])

      assert {:error, changeset} =
               Spend.replace_window("meta_api", "meta", Date.range(Days.today(), Days.today()), [synced(%{amount: Decimal.new("2.00"), currency: "dollars"})])

      assert [currency: {"must be a three-letter code", _}] = changeset.errors
      assert stored() == [{"meta_api", "Launch", "Video A", today, "10.00"}]
    end
  end

  describe "an Ads Manager export" do
    test "English headers, quoted names with commas, a day per line, nothing spent left out" do
      csv =
        Enum.join(
          [
            "\uFEFF" <> ~S{Campaign name,Ad set name,Ad name,Amount spent (USD),Reporting starts,Reporting ends},
            ~S{Launch,"Students, AR",Video A,12.34,2026-11-01,2026-11-01},
            ~S{Launch,Engineers,Carousel,0,2026-11-01,2026-11-01},
            ~S{"Brand ""2026""",,,"1,234.50",2026-11-01,2026-11-30},
            ""
          ],
          "\n"
        )

      assert {:ok, [first, second]} = SpendCsv.parse(csv)
      assert first == %{campaign: "Launch", ad_set: "Students, AR", ad: "Video A", day_from: ~D[2026-11-01], day_to: ~D[2026-11-01], amount: Decimal.new("12.34"), currency: "USD"}
      assert second.campaign == ~s(Brand "2026")
      assert second.ad_set == ""
      assert Decimal.equal?(second.amount, Decimal.new("1234.50"))
    end

    test "Spanish headers and a decimal comma" do
      csv =
        "Nombre de la campaña,Nombre del conjunto de anuncios,Nombre del anuncio,Importe gastado (ARS),Inicio del informe,Fin del informe\r\n" <>
          "Lanzamiento,Estudiantes,Video,\"1.500,75\",2026-11-02,2026-11-08\r\n"

      assert {:ok, [l]} = SpendCsv.parse(csv)
      assert l.currency == "ARS"
      assert Decimal.equal?(l.amount, Decimal.new("1500.75"))
      assert l.day_to == ~D[2026-11-08]
    end

    test "a file without the amount or the dates, or with a bad date, says why" do
      assert {:error, {:validation, %{csv: [msg]}}} = SpendCsv.parse("Campaign name,Reporting starts,Reporting ends\nA,2026-11-01,2026-11-01\n")
      assert msg =~ "amount spent"
      assert {:error, {:validation, %{csv: [msg]}}} = SpendCsv.parse("Campaign name,Amount spent (USD)\nA,1\n")
      assert msg =~ "reporting start"

      assert {:error, {:validation, %{csv: [msg]}}} =
               SpendCsv.parse("Campaign name,Amount spent (USD),Day\nA,1,01/11/2026\n")

      assert msg =~ "line 2"
      assert {:error, {:validation, %{csv: ["is empty"]}}} = SpendCsv.parse("")
    end

    defp csv_amount(cell) do
      with {:ok, [l]} <- SpendCsv.parse("Campaign name,Amount spent (USD),Day\nA,\"#{cell}\",2026-11-01\n"), do: Decimal.to_string(l.amount)
    end

    test "a separator before exactly three digits groups thousands, in either convention" do
      assert csv_amount("12,500") == "12500.00"
      assert csv_amount("1.234") == "1234.00"
      assert csv_amount("1,234,567") == "1234567.00"
      assert csv_amount("1.234.567,8") == "1234567.80"
      assert csv_amount("12,50") == "12.50"
      assert csv_amount("12.5") == "12.50"
      assert csv_amount("0.500") == "0.50"
      assert csv_amount("1500") == "1500.00"
    end

    test "an amount grouped in no convention is refused with its line" do
      for cell <- ["1,23,4", "1.2.3", "12,34.567,8", "$12.50", "-3"] do
        assert {:error, {:validation, %{csv: [msg]}}} = csv_amount(cell)
        assert msg == "line 2: #{inspect(cell)} is not an amount"
      end
    end

    test "rows of one file with the same names and days are added up, and importing again does not double them" do
      admin = Factory.insert(:account)

      csv =
        "Campaign name,Ad set name,Ad name,Amount spent (USD),Day\n" <>
          "Launch,Students,Video,10.00,2026-11-01\n" <>
          "Launch,Students,Video,2.50,2026-11-01\n" <>
          "Launch,Students,Video,4.00,2026-11-02\n"

      assert {:ok, 2} = Spend.import_csv(admin, csv, "meta")
      assert {:ok, 2} = Spend.import_csv(admin, csv, "meta")

      lines = Repo.all(AdSpend) |> Enum.map(&{&1.source, &1.day_from, Decimal.to_string(&1.amount), &1.created_by_id}) |> Enum.sort()
      assert lines == [{"import", ~D[2026-11-01], "12.50", admin.id}, {"import", ~D[2026-11-02], "4.00", admin.id}]
    end
  end

  describe "the acquisition report" do
    test "each level carries what it cost, and a campaign that spent without bringing accounts shows" do
      today = Days.today()
      account = Factory.insert(:account)

      Repo.insert!(%SignupSource{account_id: account.id, channel: "meta", paid: true, utm_campaign: "Launch", utm_term: "Students", utm_content: "Video A"})

      {:ok, 4} =
        Spend.upsert_lines([
          line(%{campaign: "launch ", ad_set: "Students", ad: "Video A", amount: Decimal.new("30.00")}),
          line(%{campaign: "Launch", ad_set: "Students", ad: "Video B", amount: Decimal.new("20.00")}),
          line(%{campaign: "Silent", ad_set: "All", ad: "Static", amount: Decimal.new("15.00")}),
          line(%{channel: "google", campaign: "999", amount: Decimal.new("5.00"), currency: "ARS"})
        ])

      report = Acquisition.report(Date.range(Date.add(today, -6), today), today)

      assert [%{currency: "USD", amount: usd}, %{currency: "ARS"}] = report.totals.spend
      assert Decimal.equal?(usd, Decimal.new("65.00"))

      launch = Enum.find(report.campaigns, &(&1.campaign == "Launch"))
      assert launch.accounts == 1
      assert [%{currency: "USD", amount: launch_usd}] = launch.spend
      assert Decimal.equal?(launch_usd, Decimal.new("50.00"))
      [students] = launch.ad_sets
      assert Enum.map(students.ads, &{&1.ad, &1.accounts}) == [{"Video A", 1}, {"Video B", 0}]
      assert Decimal.equal?(hd(Enum.find(students.ads, &(&1.ad == "Video B")).spend).amount, Decimal.new("20.00"))

      silent = Enum.find(report.campaigns, &(&1.campaign == "Silent"))
      assert silent.accounts == 0
      assert Decimal.equal?(hd(silent.spend).amount, Decimal.new("15.00"))

      assert %{accounts: 0, spend: [%{currency: "ARS"}]} = Enum.find(report.channels, &(&1.channel == "google"))
    end

    test "each level adds up its ads' impressions and clicks, nil where no line has them" do
      today = Days.today()
      paid = Factory.insert(:account)
      Factory.insert(:account)
      Repo.insert!(%SignupSource{account_id: paid.id, channel: "meta", paid: true, utm_campaign: "Launch", utm_term: "Students", utm_content: "Video A"})

      {:ok, 3} =
        Spend.upsert_lines([
          line(%{source: "meta_api", ad_set: "Students", ad: "Video A", ad_external_id: "a1", impressions: 1000, clicks: 40}),
          line(%{source: "meta_api", ad_set: "Students", ad: "Video B", ad_external_id: "a2", impressions: 500, clicks: 0}),
          line(%{channel: "google", campaign: "Typed"})
        ])

      report = Acquisition.report(Date.range(Date.add(today, -6), today), today)

      assert %{accounts: 2, impressions: 1500, clicks: 40} = report.totals
      assert %{accounts: 1, impressions: 1500, clicks: 40, spend: [_ | _]} = report.totals.ads
      assert %{impressions: 1500, clicks: 40} = Enum.find(report.channels, &(&1.channel == "meta"))
      assert %{impressions: nil, clicks: nil} = Enum.find(report.channels, &(&1.channel == "google"))

      [%{ads: ads}] = Enum.find(report.campaigns, &(&1.campaign == "Launch")).ad_sets
      assert Enum.sort(Enum.map(ads, &{&1.ad, &1.impressions, &1.clicks})) == [{"Video A", 1000, 40}, {"Video B", 500, 0}]
    end
  end

  describe "the Meta sync" do
    defp insight(attrs) do
      day = Date.to_iso8601(Days.today())

      Map.merge(
        %{
          "campaign_id" => "c1",
          "campaign_name" => "Launch",
          "adset_id" => "s1",
          "adset_name" => "Students",
          "ad_id" => "a1",
          "ad_name" => "Video A",
          "spend" => "12.30",
          "account_currency" => "USD",
          "date_start" => day,
          "date_stop" => day
        },
        attrs
      )
    end

    defp meta_configured, do: configure(%{"meta_ads_account_id" => "act_42", "meta_ads_access_token" => "EAAB-ads"})

    test "copies each ad's spend per day with Meta's ids, follows the pages, and records the outcome" do
      configure(%{"meta_ads_account_id" => "act_42", "meta_capi_access_token" => "EAAB-token"})

      HttpStub.stub([
        {"after=page2", {:ok, %{"data" => [insight(%{"ad_id" => "a3", "ad_name" => "Video C", "spend" => "4.00"})]}}},
        {"act_42/insights",
         {:ok,
          %{
            "data" => [insight(%{}), insight(%{"ad_id" => "a2", "ad_name" => "Video B", "spend" => "0"})],
            "paging" => %{"next" => "https://graph.facebook.com/v24.0/act_42/insights?after=page2"}
          }}}
      ])

      assert :ok = perform_job(MetaSpendSync, %{"days" => 1})

      lines =
        Repo.all(AdSpend)
        |> Enum.map(&{&1.source, &1.ad, Decimal.to_string(&1.amount), &1.campaign_external_id, &1.ad_set_external_id, &1.ad_external_id})
        |> Enum.sort()

      assert lines == [{"meta_api", "Video A", "12.30", "c1", "s1", "a1"}, {"meta_api", "Video C", "4.00", "c1", "s1", "a3"}]
      assert [%{headers: [{"Authorization", "Bearer EAAB-token"}], url: url} | _] = HttpStub.requests()
      assert url =~ "level=ad"
      assert url =~ "campaign_id"
      assert url =~ "inline_link_clicks"
      assert %{"ok" => true, "lines" => 2, "days" => 1} = SystemSettings.get(MetaSpendSync.status_key())
    end

    test "keeps how often each ad was shown and its link clicks; a count Meta leaves out is zero" do
      meta_configured()

      HttpStub.stub([
        {"act_42/insights",
         {:ok, %{"data" => [insight(%{"impressions" => "1200", "inline_link_clicks" => "37"}), insight(%{"ad_id" => "a2", "ad_name" => "Video B", "impressions" => "90"})]}}}
      ])

      assert :ok = perform_job(MetaSpendSync, %{"days" => 1})

      assert Repo.all(AdSpend) |> Enum.map(&{&1.ad, &1.impressions, &1.clicks}) |> Enum.sort() ==
               [{"Video A", 1200, 37}, {"Video B", 90, 0}]
    end

    test "a day Meta no longer reports is removed, and a second sync does not double the rest" do
      meta_configured()
      HttpStub.stub([{"act_42/insights", {:ok, %{"data" => [insight(%{}), insight(%{"ad_id" => "a2", "ad_name" => "Video B", "spend" => "5.00"})]}}}])
      assert :ok = perform_job(MetaSpendSync, %{"days" => 1})

      HttpStub.stub([{"act_42/insights", {:ok, %{"data" => [insight(%{"spend" => "13.00"})]}}}])
      assert :ok = perform_job(MetaSpendSync, %{"days" => 1})

      assert [%AdSpend{ad: "Video A", amount: amount}] = Repo.all(AdSpend)
      assert Decimal.equal?(amount, Decimal.new("13.00"))
    end

    test "asks one calendar month at a time" do
      meta_configured()
      HttpStub.stub([{"act_42/insights", {:ok, %{"data" => []}}}])
      today = Days.today()
      first = Date.add(today, -69)

      assert :ok = perform_job(MetaSpendSync, %{"days" => 70})

      spans =
        Enum.map(HttpStub.requests(), fn %{url: url} ->
          %{"time_range" => range} = url |> URI.parse() |> Map.fetch!(:query) |> URI.decode_query()
          %{"since" => since, "until" => until} = Jason.decode!(range)
          {Date.from_iso8601!(since), Date.from_iso8601!(until)}
        end)

      assert spans |> hd() |> elem(0) == first
      assert spans |> List.last() |> elem(1) == today
      assert length(spans) in 3..4

      for {since, until} <- spans do
        assert {since.year, since.month} == {until.year, until.month}
      end

      for [{_, until}, {since, _}] <- Enum.chunk_every(spans, 2, 1, :discard) do
        assert since == Date.add(until, 1)
      end
    end

    test "pages that never end fail the sync and save nothing" do
      meta_configured()
      {:ok, 1} = Spend.upsert_lines([line(%{source: "meta_api", ad_external_id: "old", amount: Decimal.new("1.00")})])

      HttpStub.stub([
        {"act_42/insights", {:ok, %{"data" => [insight(%{})], "paging" => %{"next" => "https://graph.facebook.com/v24.0/act_42/insights?after=again"}}}}
      ])

      assert {:error, :too_many_pages} = perform_job(MetaSpendSync, %{"days" => 1})
      assert [%AdSpend{ad_external_id: "old"}] = Repo.all(AdSpend)
      assert %{"ok" => false, "error" => error} = SystemSettings.get(MetaSpendSync.status_key())
      assert error =~ "nothing was saved"
    end

    test "a request Meta refuses is kept for the admin site and not retried; a failure on Meta's side is" do
      meta_configured()
      HttpStub.stub([{"act_42/insights", {:error, {:http_error, 400, "Unsupported get request"}}}])

      assert {:cancel, {:http_error, 400, "Unsupported get request"}} = perform_job(MetaSpendSync, %{})
      assert %{"ok" => false, "error" => "HTTP 400: Unsupported get request"} = SystemSettings.get(MetaSpendSync.status_key())

      HttpStub.stub([{"act_42/insights", {:error, {:http_error, 503, "busy"}}}])
      assert {:error, {:http_error, 503, "busy"}} = perform_job(MetaSpendSync, %{})
    end

    test "when Meta says there were too many calls, nothing is retried or called again until the wait is over" do
      meta_configured()
      HttpStub.stub([{"act_42/insights", {:error, {:rate_limited, 28, "There have been too many calls from this ad-account."}}}])

      assert {:cancel, :rate_limited} = perform_job(MetaSpendSync, %{"days" => 1})

      assert %{"ok" => false, "rate_limited" => true, "retry_after_minutes" => 28, "retry_at" => retry_at, "error" => "There have been too many calls" <> _} =
               status = SystemSettings.get(MetaSpendSync.status_key())

      {:ok, at, 0} = DateTime.from_iso8601(retry_at)
      assert_in_delta DateTime.diff(at, DateTime.utc_now()), 28 * 60, 5

      HttpStub.stub([{"act_42/insights", {:ok, %{"data" => [insight(%{})]}}}])
      assert {:cancel, :rate_limited} = perform_job(MetaSpendSync, %{"days" => 1})
      assert HttpStub.requests() == []
      assert Repo.all(AdSpend) == []

      past = DateTime.utc_now() |> DateTime.add(-60) |> DateTime.to_iso8601()
      SystemSettings.set(MetaSpendSync.status_key(), %{status | "retry_at" => past}, "Last Meta ad spend sync")

      assert :ok = perform_job(MetaSpendSync, %{"days" => 1})
      assert %{"ok" => true, "lines" => 1} = SystemSettings.get(MetaSpendSync.status_key())
    end

    test "a wait Meta does not size is taken as an hour" do
      meta_configured()
      HttpStub.stub([{"act_42/insights", {:error, {:rate_limited, nil, "Too many calls"}}}])

      assert {:cancel, :rate_limited} = perform_job(MetaSpendSync, %{})
      assert %{"retry_after_minutes" => 60} = SystemSettings.get(MetaSpendSync.status_key())
    end

    test "the daily run only calls Meta in production" do
      meta_configured()
      HttpStub.stub([{"act_42/insights", {:ok, %{"data" => [insight(%{})]}}}])

      assert {:cancel, :not_production} = perform_job(MetaSpendSync, %{"scheduled" => true})
      assert HttpStub.requests() == []

      System.put_env("DEPLOY_ENV", "production")
      on_exit(fn -> System.delete_env("DEPLOY_ENV") end)

      assert :ok = perform_job(MetaSpendSync, %{"scheduled" => true})
      assert [%AdSpend{ad: "Video A"}] = Repo.all(AdSpend)
    end

    test "the daily run is the one the schedule asks for" do
      plugins = Application.fetch_env!(:stabileo_marketing, Oban)[:plugins]
      crontab = plugins[Oban.Plugins.Cron][:crontab]
      assert {"0 9 * * *", MetaSpendSync, args: %{"scheduled" => true}} in crontab
    end

    test "without an ad account it does nothing" do
      assert {:cancel, :not_configured} = perform_job(MetaSpendSync, %{})
    end
  end
end
