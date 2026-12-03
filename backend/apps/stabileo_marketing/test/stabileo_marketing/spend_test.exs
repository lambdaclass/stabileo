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
  end

  describe "the Meta sync" do
    @insights [
      %{"campaign_name" => "Launch", "adset_name" => "Students", "ad_name" => "Video A", "spend" => "12.30", "account_currency" => "USD", "date_start" => "2026-11-01", "date_stop" => "2026-11-01"},
      %{"campaign_name" => "Launch", "adset_name" => "Students", "ad_name" => "Video B", "spend" => "0", "account_currency" => "USD", "date_start" => "2026-11-01", "date_stop" => "2026-11-01"}
    ]

    test "copies each ad's spend per day, follows the pages, and records the outcome" do
      configure(%{"meta_ads_account_id" => "act_42", "meta_capi_access_token" => "EAAB-token"})

      HttpStub.stub([
        {"after=page2", {:ok, %{"data" => [%{hd(@insights) | "ad_name" => "Video C", "spend" => "4.00"}]}}},
        {"act_42/insights", {:ok, %{"data" => @insights, "paging" => %{"next" => "https://graph.facebook.com/v24.0/act_42/insights?after=page2"}}}}
      ])

      assert :ok = perform_job(MetaSpendSync, %{"days" => 7})

      lines = Repo.all(AdSpend) |> Enum.map(&{&1.source, &1.ad, Decimal.to_string(&1.amount)}) |> Enum.sort()
      assert lines == [{"meta_api", "Video A", "12.30"}, {"meta_api", "Video C", "4.00"}]
      assert [%{headers: [{"Authorization", "Bearer EAAB-token"}], url: url} | _] = HttpStub.requests()
      assert url =~ "level=ad"
      assert %{"ok" => true, "lines" => 2, "days" => 7} = SystemSettings.get(MetaSpendSync.status_key())
    end

    test "a failure is kept for the admin site and retried" do
      configure(%{"meta_ads_account_id" => "42", "meta_ads_access_token" => "EAAB-ads"})
      HttpStub.stub([{"act_42/insights", {:error, {:http_error, 400, "Unsupported get request"}}}])

      assert {:error, _} = perform_job(MetaSpendSync, %{})
      assert %{"ok" => false, "error" => "HTTP 400: Unsupported get request"} = SystemSettings.get(MetaSpendSync.status_key())
    end

    test "without an ad account it does nothing" do
      assert {:cancel, :not_configured} = perform_job(MetaSpendSync, %{})
    end
  end
end
