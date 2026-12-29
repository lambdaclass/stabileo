defmodule StabileoMarketing.ActivityTest do
  use StabileoMarketing.ConnCase, async: false

  alias StabileoMarketing.Workers.{MetaConversionSender, TikTokConversionSender, XConversionSender}
  alias StabileoRepo.Schemas.{AccountActiveDay, AccountMilestone}

  setup do
    account = Factory.insert(:account)
    {:ok, _} = StabileoAuth.Consents.record(account, "usage_analytics", true)
    %{account: account, token: log_in(account)}
  end

  defp consented, do: %{"consent" => true, "fbp" => "fb.1.1700000000.123"}

  test "POST /activity records today and the new milestones, once; FirstSave goes to Meta once", %{account: account, token: token} do
    configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})

    body =
      request(
        :post,
        "/activity",
        %{"milestones" => ["first_analysis", "first_save", "nonsense"], "page" => "/app", "attribution" => consented()},
        token
      )
      |> json_body(200)

    assert Enum.sort(body["data"]["recorded"]) == ["activation", "first_analysis", "first_save"]

    again = request(:post, "/activity", %{"milestones" => ["first_save", "first_export"]}, token) |> json_body(200)
    assert again["data"]["recorded"] == ["first_export"]

    kinds = from(m in AccountMilestone, where: m.account_id == ^account.id, select: m.kind) |> Repo.all() |> Enum.sort()
    assert kinds == ["activation", "first_analysis", "first_export", "first_save"]
    assert [%{day: day}] = Repo.all(from(d in AccountActiveDay, where: d.account_id == ^account.id))
    assert day == StabileoMarketing.Days.today()

    hash = Base.encode16(:crypto.hash(:sha256, account.id), case: :lower)
    sent = all_enqueued(worker: MetaConversionSender) |> Enum.map(&hd(&1.args["events"])) |> Enum.sort_by(& &1["event_name"])
    assert Enum.map(sent, &{&1["event_name"], &1["event_id"]}) == [{"Activation", "activation-" <> hash}, {"FirstSave", "first_save-" <> hash}]
  end

  test "FirstSave goes to TikTok and X once, with the ids their pixels send", %{account: account, token: token} do
    configure(%{
      "tiktok_pixel_id" => "CTESTPIXEL0123456789",
      "tiktok_events_access_token" => "tt-token-0123456789",
      "x_pixel_id" => "oka17",
      "x_conversions_access_token" => "x-token-0123456789",
      "x_sign_up_event_id" => "ol288",
      "x_first_save_event_id" => "ol299"
    })

    attribution = %{"consent" => true, "ttp" => "2bcDEFgh-ijk_LMN", "twclid" => "26l6412g5p4iyj65a2oic2ayg2"}
    body = request(:post, "/activity", %{"milestones" => ["first_save"], "page" => "/app", "attribution" => attribution}, token) |> json_body(200)
    assert body["data"]["recorded"] == ["first_save"]
    request(:post, "/activity", %{"milestones" => ["first_save"], "attribution" => attribution}, token) |> json_body(200)

    event_id = "first_save-" <> Base.encode16(:crypto.hash(:sha256, account.id), case: :lower)

    assert [tiktok] = all_enqueued(worker: TikTokConversionSender)
    assert %{"event" => "FirstSave", "event_id" => ^event_id, "user" => %{"ttp" => "2bcDEFgh-ijk_LMN"}} = hd(tiktok.args["events"])

    assert [x] = all_enqueued(worker: XConversionSender)
    assert %{"event_id" => "tw-oka17-ol299", "conversion_id" => ^event_id, "identifiers" => [%{"twclid" => "26l6412g5p4iyj65a2oic2ayg2"}]} = hd(x.args["conversions"])

    assert all_enqueued(worker: MetaConversionSender) == []
  end

  test "FirstSave stays off Meta without advertising consent", %{account: account, token: token} do
    configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})

    body = request(:post, "/activity", %{"milestones" => ["first_save"], "attribution" => %{"fbp" => "fb.1.1.1"}}, token) |> json_body(200)

    assert body["data"]["recorded"] == ["first_save"]
    assert Repo.exists?(from(m in AccountMilestone, where: m.account_id == ^account.id))
    assert all_enqueued(worker: MetaConversionSender) == []
  end

  test "nothing is recorded for an account that does not share usage" do
    configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})
    account = Factory.insert(:account)
    {:ok, _} = StabileoAuth.Consents.record(account, "usage_analytics", false)

    body =
      request(:post, "/activity", %{"milestones" => ["first_save"], "attribution" => consented()}, log_in(account))
      |> json_body(200)

    assert body["data"]["recorded"] == []
    assert Repo.aggregate(from(d in AccountActiveDay, where: d.account_id == ^account.id), :count) == 0
    assert Repo.aggregate(from(m in AccountMilestone, where: m.account_id == ^account.id), :count) == 0
    assert all_enqueued(worker: MetaConversionSender) == []
  end

  test "an empty call records only the day", %{account: account, token: token} do
    assert request(:post, "/activity", %{}, token) |> json_body(200) == %{"data" => %{"recorded" => []}}
    assert Repo.aggregate(from(d in AccountActiveDay, where: d.account_id == ^account.id), :count) == 1
  end

  test "422 for a milestones value that is not a short list of names", %{token: token} do
    for bad <- ["first_save", [1], ["a", "b", "c", "d", "e"]] do
      body = request(:post, "/activity", %{"milestones" => bad}, token) |> json_body(422)
      assert body["error"] == "validation_error"
      assert body["details"]["milestones"] == ["must be a list of at most 4 milestone names"]
    end
  end

  test "every milestone the browser reports fits in one call", %{account: account, token: token} do
    body =
      request(:post, "/activity", %{"milestones" => ["first_analysis", "first_save", "first_export", "first_tutorial"]}, token)
      |> json_body(200)

    assert Enum.sort(body["data"]["recorded"]) == ["activation", "first_analysis", "first_export", "first_save", "first_tutorial"]
    assert kinds(account) == ["activation", "first_analysis", "first_export", "first_save", "first_tutorial"]
  end

  defp kinds(account),
    do: from(m in AccountMilestone, where: m.account_id == ^account.id, select: m.kind) |> Repo.all() |> Enum.sort()

  defp hashed(account), do: Base.encode16(:crypto.hash(:sha256, account.id), case: :lower)

  defp events(worker), do: worker |> all_enqueued_for() |> Enum.flat_map(&(&1.args["events"] || []))

  defp all_enqueued_for(worker), do: all_enqueued(worker: worker)

  defp signed_up(account, days_ago) do
    at = DateTime.utc_now() |> DateTime.add(-days_ago * 86_400) |> DateTime.truncate(:second)
    Repo.update_all(from(a in StabileoRepo.Schemas.Account, where: a.id == ^account.id), set: [inserted_at: at])
    Repo.get!(StabileoRepo.Schemas.Account, account.id)
  end

  describe "activation" do
    test "the first analysis activates the account, once, and Meta gets Activation with the pixel's id", %{account: account, token: token} do
      configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})

      first = request(:post, "/activity", %{"milestones" => ["first_analysis"], "page" => "/app/basic", "attribution" => consented()}, token) |> json_body(200)
      assert Enum.sort(first["data"]["recorded"]) == ["activation", "first_analysis"]

      later = request(:post, "/activity", %{"milestones" => ["first_tutorial"], "attribution" => consented()}, token) |> json_body(200)
      assert later["data"]["recorded"] == ["first_tutorial"]

      assert [event] = events(MetaConversionSender)
      assert event["event_name"] == "Activation"
      assert event["event_id"] == "activation-" <> hashed(account)
      assert event["custom_data"] == %{"via" => "solve"}
      assert event["event_source_url"] =~ ~r{/app/basic\z}
      assert event["user_data"]["external_id"] == hashed(account)
      assert event["user_data"]["fbp"] == "fb.1.1700000000.123"
    end

    test "a finished walkthrough activates the account too, and says so", %{account: account, token: token} do
      configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})

      body = request(:post, "/activity", %{"milestones" => ["first_tutorial"], "attribution" => consented()}, token) |> json_body(200)

      assert Enum.sort(body["data"]["recorded"]) == ["activation", "first_tutorial"]
      assert [%{"event_name" => "Activation", "custom_data" => %{"via" => "tutorial"}}] = events(MetaConversionSender)
      assert "activation" in kinds(account)
    end

    test "after the first week nothing activates the account", %{account: account} do
      configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})
      account = signed_up(account, 8)

      body = request(:post, "/activity", %{"milestones" => ["first_analysis"], "attribution" => consented()}, log_in(account)) |> json_body(200)

      assert body["data"]["recorded"] == ["first_analysis"]
      refute "activation" in kinds(account)
      assert events(MetaConversionSender) == []
    end

    test "is recorded without advertising consent, and sent nowhere", %{account: account, token: token} do
      configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})

      body = request(:post, "/activity", %{"milestones" => ["first_analysis"], "attribution" => %{"fbp" => "fb.1.1.1"}}, token) |> json_body(200)

      assert Enum.sort(body["data"]["recorded"]) == ["activation", "first_analysis"]
      assert "activation" in kinds(account)
      assert events(MetaConversionSender) == []
    end

    test "the browser cannot claim the server's milestones", %{account: account, token: token} do
      configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})

      body = request(:post, "/activity", %{"milestones" => ["activation", "returned"], "attribution" => consented()}, token) |> json_body(200)

      assert body["data"]["recorded"] == []
      assert kinds(account) == []
      assert events(MetaConversionSender) == []
    end

    test "TikTok gets it with the same id, and X only once its event is configured", %{account: account, token: token} do
      configure(%{
        "tiktok_pixel_id" => "CTESTPIXEL0123456789",
        "tiktok_events_access_token" => "tt-token-0123456789",
        "x_pixel_id" => "oka17",
        "x_conversions_access_token" => "x-token-0123456789",
        "x_activation_event_id" => "ol311"
      })

      request(:post, "/activity", %{"milestones" => ["first_tutorial"], "attribution" => consented()}, token) |> json_body(200)

      id = "activation-" <> hashed(account)
      assert [%{"event" => "Activation", "event_id" => ^id, "properties" => %{"via" => "tutorial"}}] = events(TikTokConversionSender)
      assert [x] = all_enqueued(worker: XConversionSender)
      assert %{"event_id" => "tw-oka17-ol311", "conversion_id" => ^id} = hd(x.args["conversions"])
    end
  end

  describe "coming back" do
    test "the first new day between days 1 and 7 is a ReturnVisit for Meta, once", %{account: account} do
      configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})
      account = signed_up(account, 2)
      token = log_in(account)

      first = request(:post, "/activity", %{"attribution" => consented(), "page" => "/app/pro"}, token) |> json_body(200)
      assert first["data"]["recorded"] == ["returned"]
      again = request(:post, "/activity", %{"attribution" => consented()}, token) |> json_body(200)
      assert again["data"]["recorded"] == []

      assert [event] = events(MetaConversionSender)
      assert event["event_name"] == "ReturnVisit"
      assert event["event_id"] == "return-" <> hashed(account)
      refute Map.has_key?(event, "custom_data")
      assert all_enqueued(worker: XConversionSender) == []
    end

    test "not on the day of the sign-up, nor after the first week", %{account: account} do
      configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})

      assert request(:post, "/activity", %{"attribution" => consented()}, log_in(account)) |> json_body(200) == %{"data" => %{"recorded" => []}}

      late = signed_up(Factory.insert(:account), 9)
      {:ok, _} = StabileoAuth.Consents.record(late, "usage_analytics", true)
      assert request(:post, "/activity", %{"attribution" => consented()}, log_in(late)) |> json_body(200) == %{"data" => %{"recorded" => []}}

      assert events(MetaConversionSender) == []
    end
  end

  test "401 without a session" do
    assert request(:post, "/activity", %{"milestones" => ["first_save"]}) |> json_body(401) |> Map.has_key?("error")
  end
end
