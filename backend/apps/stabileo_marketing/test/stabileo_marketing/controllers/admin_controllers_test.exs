defmodule StabileoMarketing.Controllers.AdminTest do
  use StabileoMarketing.ConnCase, async: false

  alias StabileoRepo.Schemas.SignupSource

  setup do
    admin = Factory.insert(:admin)
    %{token: admin_log_in(admin), admin: admin}
  end

  describe "settings" do
    test "GET shows the tracking ids and whether the Conversions API token is set", %{
      token: token
    } do
      configure(%{
        "meta_pixel_id" => "123456789",
        "meta_capi_access_token" => "EAAB-capi-token-0123456789"
      })

      body = admin_request(:get, "/settings", %{}, token) |> json_body(200)

      assert body["data"] == %{
               "meta_pixel_id" => "123456789",
               "gtm_container_id" => nil,
               "meta_capi_access_token" => true,
               "meta_capi_test_event_code" => nil,
               "meta_ads_account_id" => nil,
               "meta_ads_access_token" => false,
               "tiktok_pixel_id" => nil,
               "tiktok_events_access_token" => false,
               "tiktok_test_event_code" => nil,
               "x_pixel_id" => nil,
               "x_conversions_access_token" => false,
               "x_sign_up_event_id" => nil,
               "x_first_save_event_id" => nil,
               "x_activation_event_id" => nil,
               "meta_ad_spend_sync" => nil
             }

      refute Jason.encode!(body) =~ "EAAB-capi"
    end

    test "401 without a session and 401 for a product session" do
      assert admin_request(:get, "/settings") |> json_body(401) |> Map.has_key?("error")
      user = Factory.insert(:account)

      assert admin_request(:get, "/settings", %{}, log_in(user))
             |> json_body(401)
             |> Map.has_key?("error")
    end
  end

  describe "acquisition" do
    test "counts the period's accounts by channel and trigger", %{token: token} do
      account = Factory.insert(:account)

      Repo.insert!(%SignupSource{
        account_id: account.id,
        channel: "google",
        paid: true,
        trigger: "gate.save",
        utm_campaign: "77"
      })

      data =
        admin_request(:get, "/acquisition", %{"days" => "7"}, token)
        |> json_body(200)
        |> Map.fetch!("data")

      assert %{"channel" => "google", "accounts" => 1, "paid" => 1} =
               Enum.find(data["channels"], &(&1["channel"] == "google"))

      assert Enum.any?(data["triggers"], &(&1["trigger"] == "gate.save" and &1["accounts"] == 1))
      assert [%{"campaign" => "77", "channel" => "google", "accounts" => 1}] = data["campaigns"]
      assert length(data["daily"]) == 7
    end

    test "counts who activated, who finished a walkthrough, and how long activation took", %{
      token: token
    } do
      signed = DateTime.utc_now() |> DateTime.add(-3 * 3600) |> DateTime.truncate(:second)
      [solved, toured, idle] = for _ <- 1..3, do: Factory.insert(:account)
      ids = Enum.map([solved, toured, idle], & &1.id)

      Repo.update_all(from(a in StabileoRepo.Schemas.Account, where: a.id in ^ids),
        set: [inserted_at: signed]
      )

      for a <- [solved, toured, idle],
          do:
            Repo.insert!(%SignupSource{
              account_id: a.id,
              channel: "meta",
              paid: true,
              utm_campaign: "arranque"
            })

      reach = fn account, kind, hours ->
        Repo.insert!(%StabileoRepo.Schemas.AccountMilestone{
          account_id: account.id,
          kind: kind,
          occurred_at: DateTime.add(signed, hours * 3600)
        })
      end

      reach.(solved, "first_analysis", 1)
      reach.(solved, "activation", 1)
      reach.(toured, "first_tutorial", 2)
      reach.(toured, "activation", 2)

      data =
        admin_request(:get, "/acquisition", %{"days" => "7"}, token)
        |> json_body(200)
        |> Map.fetch!("data")

      assert %{
               "accounts" => 3,
               "activated" => 2,
               "tutorial" => 1,
               "analyzed" => 1,
               "median_hours_to_activation" => 1.5
             } =
               data["totals"]["ads"]

      assert [%{"campaign" => "arranque", "activated" => 2}] = data["campaigns"]
    end

    test "422 for a bad period", %{token: token} do
      body =
        admin_request(
          :get,
          "/acquisition",
          %{"from" => "2026-11-05", "to" => "2026-11-01"},
          token
        )
        |> json_body(422)

      assert body["details"]["period"] == ["must be from and to dates, or days from 1 to 366"]
    end

    test "422, not a crash, for a period given as lists or maps", %{token: token} do
      for params <- [
            %{"from" => ["2026-11-01"], "to" => "2026-11-05"},
            %{"days" => %{"n" => "7"}},
            %{"days" => ["7"]}
          ] do
        body = admin_request(:get, "/acquisition", params, token) |> json_body(422)
        assert body["details"]["period"] == ["must be from and to dates, or days from 1 to 366"]
      end
    end
  end

  describe "ad accounts" do
    test "lists the accounts an ad brought with what each did, and the summary", %{token: token} do
      account = Factory.insert(:account)
      {:ok, _} = StabileoAuth.Consents.record(account, "usage_analytics", true)

      Repo.insert!(%SignupSource{
        account_id: account.id,
        channel: "meta",
        paid: true,
        utm_campaign: "arranque",
        utm_term: "Estudiantes",
        utm_content: "Video A"
      })

      Repo.insert!(%StabileoRepo.Schemas.AccountMilestone{
        account_id: account.id,
        kind: "first_tutorial",
        occurred_at: DateTime.utc_now() |> DateTime.truncate(:second)
      })

      organic = Factory.insert(:account)
      Repo.insert!(%SignupSource{account_id: organic.id, channel: "direct", paid: false})

      data =
        admin_request(:get, "/ad-accounts", %{"days" => "7"}, token)
        |> json_body(200)
        |> Map.fetch!("data")

      assert Map.keys(data) |> Enum.sort() == ~w(accounts cohorts organic period retention totals truncated)
      assert [row] = data["accounts"]

      assert Map.keys(row) |> Enum.sort() ==
               ~w(activated ad ad_set age campaign category channel cohort days_active email exported_at hours_to_first_result id last_active_on name outcome retained retained_eligible retained_on returned_week1 saved_at signed_up_at solved_at tracked tutorial_at week1_eligible)

      assert %{
               "id" => id,
               "outcome" => "tutorial",
               "campaign" => "arranque",
               "ad_set" => "Estudiantes",
               "ad" => "Video A",
               "tracked" => true
             } = row

      assert id == account.id

      assert data["totals"]["outcomes"] == %{
               "solved" => 0,
               "tutorial" => 1,
               "none" => 0,
               "untracked" => 0
             }

      assert data["totals"]["so_far"] == %{"first_result" => 1, "returned_week1" => 0, "retained" => 0}
      assert %{"judged_after" => _, "definition" => %{"min_days" => _}} = data["retention"]
      assert data["organic"]["accounts"] == 1
    end

    test "422 for a bad period", %{token: token} do
      body =
        admin_request(
          :get,
          "/ad-accounts",
          %{"from" => "2026-11-05", "to" => "2026-11-01"},
          token
        )
        |> json_body(422)

      assert body["details"]["period"] == ["must be from and to dates, or days from 1 to 366"]
    end

    test "401 without a session and 401 for a product session" do
      assert admin_request(:get, "/ad-accounts") |> json_body(401) |> Map.has_key?("error")
      user = Factory.insert(:account)

      assert admin_request(:get, "/ad-accounts", %{}, log_in(user))
             |> json_body(401)
             |> Map.has_key?("error")
    end
  end

  describe "lifecycle" do
    test "answers the days, the categories and the definition it used", %{token: token} do
      account = Factory.insert(:account)
      {:ok, _} = StabileoAuth.Consents.record(account, "usage_analytics", true)
      today = StabileoMarketing.Days.today()
      Repo.insert!(%StabileoRepo.Schemas.AccountActiveDay{account_id: account.id, day: today})

      data =
        admin_request(
          :get,
          "/lifecycle",
          %{"days" => "7", "min_days" => "1", "window" => "7"},
          token
        )
        |> json_body(200)
        |> Map.fetch!("data")

      assert data["definition"] == %{
               "min_days" => 1,
               "window" => 7,
               "weeks" => nil,
               "min_weeks" => nil,
               "require" => nil
             }

      assert length(data["daily"]) == 7
      assert %{"signups" => 2, "active" => 1} = List.last(data["daily"])
      assert data["categories"]["active"] == 1
    end

    test "narrows to an institution's accounts", %{token: token} do
      Factory.insert(:account)
      nobody = Ecto.UUID.generate()

      data =
        admin_request(:get, "/lifecycle", %{"institution" => nobody}, token)
        |> json_body(200)
        |> Map.fetch!("data")

      assert data["accounts"] == 0
    end

    test "422 for a definition that cannot hold or an institution that is not an id", %{
      token: token
    } do
      assert %{"details" => %{"definition" => [_]}} =
               admin_request(:get, "/lifecycle", %{"min_days" => "9", "window" => "7"}, token)
               |> json_body(422)

      assert %{"details" => %{"institution" => [_]}} =
               admin_request(:get, "/lifecycle", %{"institution" => "x"}, token) |> json_body(422)

      for params <- [
            %{"min_days" => %{"n" => "2"}},
            %{"window" => ["7"]},
            %{"require" => ["first_save"]}
          ] do
        assert %{"details" => %{"definition" => [_]}} =
                 admin_request(:get, "/lifecycle", params, token) |> json_body(422)
      end
    end

    test "without a definition of its own it uses the panel's; with one, only for that request",
         %{token: token} do
      account = Factory.insert(:account)
      {:ok, _} = StabileoAuth.Consents.record(account, "usage_analytics", true)
      today = StabileoMarketing.Days.today()

      for ago <- [0, 7, 14],
          do:
            Repo.insert!(%StabileoRepo.Schemas.AccountActiveDay{
              account_id: account.id,
              day: Date.add(today, -ago)
            })

      admin_request(
        :put,
        "/active-definition",
        %{"min_days" => 1, "weeks" => 4, "min_weeks" => 4},
        token
      )
      |> json_body(200)

      active = fn params ->
        (admin_request(:get, "/lifecycle", params, token)
         |> json_body(200))["data"]["categories"]["active"]
      end

      assert active.(%{}) == 0
      assert active.(%{"min_days" => "1", "weeks" => "4", "min_weeks" => "3"}) == 1
      assert active.(%{}) == 0
    end
  end

  describe "active definition" do
    test "starts as the default; PUT saves it for every admin and is in the audit log", %{
      token: token,
      admin: admin
    } do
      assert admin_request(:get, "/active-definition", %{}, token)
             |> json_body(200)
             |> Map.fetch!("data") ==
               %{
                 "min_days" => 2,
                 "window" => 30,
                 "weeks" => nil,
                 "min_weeks" => nil,
                 "require" => nil
               }

      wanted = %{
        "min_days" => 1,
        "window" => 28,
        "weeks" => 4,
        "min_weeks" => 3,
        "require" => "first_analysis"
      }

      sent = Map.delete(wanted, "window")

      assert (admin_request(:put, "/active-definition", sent, token) |> json_body(200))["data"] ==
               wanted

      other = Factory.insert(:admin, email: "second-admin@example.com")

      assert (admin_request(:get, "/active-definition", %{}, admin_log_in(other))
              |> json_body(200))["data"] == wanted

      assert [entry] =
               Repo.all(
                 from(a in StabileoRepo.Schemas.AdminAction,
                   where: a.action == "active_definition.update"
                 )
               )

      assert entry.admin_id == admin.id
      assert entry.details == wanted
    end

    test "422 for one that cannot hold or for nothing at all, and the saved one stays", %{
      token: token
    } do
      admin_request(:put, "/active-definition", %{"min_days" => 3, "window" => 14}, token)
      |> json_body(200)

      for params <- [
            %{},
            %{"min_days" => 8, "weeks" => 4},
            %{"min_weeks" => 3},
            %{"weeks" => 4, "min_weeks" => 5},
            %{"weeks" => 1},
            %{"weeks" => [4]},
            %{"min_days" => 9, "window" => 7}
          ] do
        body = admin_request(:put, "/active-definition", params, token) |> json_body(422)
        assert %{"error" => "validation_error", "details" => %{"definition" => [_]}} = body
      end

      assert %{"min_days" => 3, "window" => 14} =
               (admin_request(:get, "/active-definition", %{}, token) |> json_body(200))["data"]

      assert Repo.aggregate(
               from(a in StabileoRepo.Schemas.AdminAction,
                 where: a.action == "active_definition.update"
               ),
               :count
             ) == 1
    end

    test "401 without a session and 401 for a product session" do
      user = log_in(Factory.insert(:account))

      for {method, params} <- [{:get, %{}}, {:put, %{"min_days" => 1}}], token <- [nil, user] do
        assert admin_request(method, "/active-definition", params, token)
               |> json_body(401)
               |> Map.has_key?("error")
      end
    end
  end
end
