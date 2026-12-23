defmodule StabileoMarketing.SignUpsTest do
  use StabileoMarketing.ConnCase, async: false

  alias StabileoAuth.UserOAuth
  alias StabileoMarketing.Workers.{MetaConversionSender, TikTokConversionSender, XConversionSender}
  alias StabileoRepo.Schemas.{Account, SignupSource}

  @verifier "sign-ups-test-verifier-0123456789abcdefghijk"

  defp sign_up(email, attrs) do
    user = %{"email" => email, "email_verified" => true, "name" => "Ada", "sub" => "g-" <> email}
    {:ok, code} = UserOAuth.sign_in(user, UserOAuth.challenge(@verifier))
    {:ok, %{signup_token: token}} = UserOAuth.exchange(code, @verifier)

    UserOAuth.register(token, Map.merge(%{"accept_terms" => true}, attrs), %{
      ip_address: "203.0.113.9",
      user_agent: "Mozilla/5.0 test"
    })
  end

  test "an account from a Meta ad keeps its source and queues CompleteRegistration with its id" do
    configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})

    assert {:ok, payload} =
             sign_up("ads1@gmail.com", %{
               "source" => %{"utm_source" => "ig", "utm_medium" => "paid", "utm_campaign" => "c1", "trigger" => "gate.save", "page" => "/app"},
               "attribution" => %{"consent" => true, "fbp" => "fb.1.1700000000.123", "fbc" => "fb.1.1700000000.IwAR", "evil" => "x"}
             })

    account = Repo.get_by!(Account, email: "ads1@gmail.com")
    assert payload.account.id == account.id

    source = Repo.get_by!(SignupSource, account_id: account.id)
    assert {source.channel, source.paid, source.utm_campaign, source.trigger} == {"meta", true, "c1", "gate.save"}

    assert [job] = all_enqueued(worker: MetaConversionSender)
    assert [event] = job.args["events"]
    assert event["event_name"] == "CompleteRegistration"
    assert event["event_id"] == Base.encode16(:crypto.hash(:sha256, account.id), case: :lower)
    refute inspect(job.args) =~ account.id
    assert event["action_source"] == "website"
    assert event["event_source_url"] == "http://localhost:4000/app"
    assert event["user_data"]["em"] == Base.encode16(:crypto.hash(:sha256, "ads1@gmail.com"), case: :lower)
    assert event["user_data"]["external_id"] == Base.encode16(:crypto.hash(:sha256, account.id), case: :lower)
    assert event["user_data"]["fbp"] == "fb.1.1700000000.123"
    assert event["user_data"]["client_ip_address"] == "203.0.113.9"
    refute Map.has_key?(event["user_data"], "evil")
    refute Map.has_key?(event["user_data"], "consent")
    refute inspect(job.args) =~ "EAAB-token"
  end

  @tiktok %{"tiktok_pixel_id" => "CTESTPIXEL0123456789", "tiktok_events_access_token" => "tt-token-0123456789"}
  @x %{"x_pixel_id" => "oka17", "x_conversions_access_token" => "x-token-0123456789", "x_sign_up_event_id" => "ol288"}

  test "an account from a TikTok ad keeps its source and queues CompleteRegistration for TikTok alone" do
    configure(@tiktok)

    assert {:ok, _payload} =
             sign_up("ads8@gmail.com", %{
               "source" => %{"utm_source" => "tiktok", "utm_medium" => "paid", "utm_campaign" => "c2", "ttclid" => "E.C.P.abc-123", "page" => "/app"},
               "attribution" => %{"consent" => true, "ttp" => "2bcDEFgh-ijk_LMN", "ttclid" => "E.C.P.abc-123", "fbp" => "fb.1.1700000000.123"}
             })

    account = Repo.get_by!(Account, email: "ads8@gmail.com")
    hashed_id = Base.encode16(:crypto.hash(:sha256, account.id), case: :lower)

    source = Repo.get_by!(SignupSource, account_id: account.id)
    assert {source.channel, source.paid, source.utm_campaign, source.ttclid} == {"tiktok", true, "c2", "E.C.P.abc-123"}

    assert [job] = all_enqueued(worker: TikTokConversionSender)
    assert [event] = job.args["events"]
    assert event["event"] == "CompleteRegistration"
    assert event["event_id"] == hashed_id
    assert is_integer(event["event_time"])
    assert event["page"] == %{"url" => "http://localhost:4000/app"}

    assert event["user"] == %{
             "ttclid" => "E.C.P.abc-123",
             "ttp" => "2bcDEFgh-ijk_LMN",
             "email" => Base.encode16(:crypto.hash(:sha256, "ads8@gmail.com"), case: :lower),
             "external_id" => hashed_id,
             "ip" => "203.0.113.9",
             "user_agent" => "Mozilla/5.0 test"
           }

    refute inspect(job.args) =~ account.id
    refute inspect(job.args) =~ "tt-token"
    assert all_enqueued(worker: MetaConversionSender) == []
    assert all_enqueued(worker: XConversionSender) == []
  end

  test "an account from an X ad keeps its source and queues the sign-up event for X alone" do
    configure(@x)

    assert {:ok, _payload} =
             sign_up("ads9@gmail.com", %{
               "source" => %{"utm_source" => "x", "utm_medium" => "paid", "twclid" => "26l6412g5p4iyj65a2oic2ayg2", "page" => "/app"},
               "attribution" => %{"consent" => true, "twclid" => "26l6412g5p4iyj65a2oic2ayg2"}
             })

    account = Repo.get_by!(Account, email: "ads9@gmail.com")

    source = Repo.get_by!(SignupSource, account_id: account.id)
    assert {source.channel, source.paid, source.twclid} == {"x", true, "26l6412g5p4iyj65a2oic2ayg2"}

    assert [job] = all_enqueued(worker: XConversionSender)
    assert [conversion] = job.args["conversions"]
    assert conversion["event_id"] == "tw-oka17-ol288"
    assert conversion["conversion_id"] == Base.encode16(:crypto.hash(:sha256, account.id), case: :lower)
    assert {:ok, %DateTime{}, 0} = DateTime.from_iso8601(conversion["conversion_time"])
    assert conversion["event_source_url"] == "http://localhost:4000/app"

    assert conversion["identifiers"] == [
             %{
               "twclid" => "26l6412g5p4iyj65a2oic2ayg2",
               "hashed_email" => Base.encode16(:crypto.hash(:sha256, "ads9@gmail.com"), case: :lower),
               "ip_address" => "203.0.113.9",
               "user_agent" => "Mozilla/5.0 test"
             }
           ]

    refute inspect(job.args) =~ account.id
    refute inspect(job.args) =~ "x-token"
    assert all_enqueued(worker: TikTokConversionSender) == []
  end

  test "with every platform set, one sign-up queues one job for each" do
    configure(Map.merge(Map.merge(@tiktok, @x), %{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"}))

    assert {:ok, _payload} = sign_up("ads10@gmail.com", %{"attribution" => %{"consent" => true}})

    assert [_] = all_enqueued(worker: MetaConversionSender)
    assert [_] = all_enqueued(worker: TikTokConversionSender)
    assert [_] = all_enqueued(worker: XConversionSender)
  end

  test "without advertising consent nothing goes to TikTok or X" do
    configure(Map.merge(@tiktok, @x))

    assert {:ok, _payload} =
             sign_up("ads11@gmail.com", %{
               "source" => %{"ttclid" => "E.C.P.abc-123"},
               "attribution" => %{"ttclid" => "E.C.P.abc-123", "twclid" => "26l6412g5p4iyj65a2oic2ayg2"}
             })

    account = Repo.get_by!(Account, email: "ads11@gmail.com")
    source = Repo.get_by(SignupSource, account_id: account.id)
    assert source == nil or (source.channel == "direct" and source.ttclid == nil)
    assert all_enqueued(worker: TikTokConversionSender) == []
    assert all_enqueued(worker: XConversionSender) == []
  end

  test "X gets nothing for an event it has no id for, and an identifier that is not one is dropped" do
    configure(Map.merge(@tiktok, Map.delete(@x, "x_sign_up_event_id")))

    assert {:ok, _payload} =
             sign_up("ads12@gmail.com", %{
               "attribution" => %{"consent" => true, "ttp" => "bad" <> <<0>>, "ttclid" => "has space", "twclid" => "ok"}
             })

    assert {:ok, _payload} =
             sign_up("ads13@gmail.com", %{"attribution" => %{"consent" => true, "ttclid" => "E.C.P.Cn0/ab+cd_ef-gh=" <> String.duplicate("a", 600)}})

    assert all_enqueued(worker: XConversionSender) == []
    assert [long, job] = all_enqueued(worker: TikTokConversionSender) |> Enum.sort_by(& &1.id, :desc)
    user = hd(job.args["events"])["user"]
    refute Map.has_key?(user, "ttp")
    refute Map.has_key?(user, "ttclid")
    assert hd(long.args["events"])["user"]["ttclid"] == "E.C.P.Cn0/ab+cd_ef-gh=" <> String.duplicate("a", 600)
  end

  test "without the pixel and token nothing is queued, and the account still records a direct visit" do
    assert {:ok, _payload} = sign_up("ads2@gmail.com", %{})
    account = Repo.get_by!(Account, email: "ads2@gmail.com")
    assert Repo.get_by!(SignupSource, account_id: account.id).channel == "direct"
    assert all_enqueued(worker: MetaConversionSender) == []
  end

  test "without advertising consent only the in-app trigger is kept and nothing goes to Meta" do
    configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})

    assert {:ok, _} =
             sign_up("ads5@gmail.com", %{
               "source" => %{
                 "utm_source" => "ig",
                 "utm_medium" => "paid",
                 "utm_campaign" => "c1",
                 "fbclid" => "IwAR-click",
                 "gclid" => "gclid-1",
                 "referrer" => "instagram.com",
                 "landing" => "/es/",
                 "page" => "/es/register",
                 "trigger" => "register.hero"
               },
               "attribution" => %{"fbp" => "fb.1.1700000000.123"}
             })

    account = Repo.get_by!(Account, email: "ads5@gmail.com")
    source = Repo.get_by!(SignupSource, account_id: account.id)
    assert source.trigger == "register.hero"
    assert source.channel == "direct"

    for field <- [:utm_source, :utm_medium, :utm_campaign, :fbclid, :gclid, :referrer, :landing_path],
        do: assert(Map.fetch!(source, field) == nil, "#{field} kept without consent")

    assert all_enqueued(worker: MetaConversionSender) == []
  end

  test "with advertising consent the campaign is kept" do
    assert {:ok, _} =
             sign_up("ads7@example.invalid", %{
               "source" => %{"utm_source" => "ig", "utm_medium" => "paid", "utm_campaign" => "c1"},
               "attribution" => %{"consent" => true}
             })

    account = Repo.get_by!(Account, email: "ads7@example.invalid")
    assert Repo.get_by!(SignupSource, account_id: account.id).utm_campaign == "c1"
  end

  test "a source that cannot be kept never costs the sign-up" do
    assert {:ok, _payload} = sign_up("ads3@gmail.com", %{"source" => %{"trigger" => String.duplicate("t", 300)}})
    account = Repo.get_by!(Account, email: "ads3@gmail.com")
    assert Repo.get_by!(SignupSource, account_id: account.id).trigger == String.duplicate("t", 255)
    assert Repo.get_by(Account, email: "ads3@gmail.com")
  end

  test "a pixel cookie with a NUL byte is dropped instead of failing the sign-up" do
    configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})
    assert {:ok, _} = sign_up("ads4@gmail.com", %{"attribution" => %{"consent" => true, "fbp" => "fb.1." <> <<0>>}})
    assert [job] = all_enqueued(worker: MetaConversionSender)
    refute Map.has_key?(hd(job.args["events"])["user_data"], "fbp")
  end

  test "an unreadable page is left out of the event instead of failing the sign-up" do
    configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-token-0123456789"})
    user = %{"email" => "ads6@gmail.com", "email_verified" => true, "name" => "Ada", "sub" => "g-ads6"}
    {:ok, code} = UserOAuth.sign_in(user, UserOAuth.challenge(@verifier))
    {:ok, %{signup_token: token}} = UserOAuth.exchange(code, @verifier)

    assert {:ok, _} =
             UserOAuth.register(
               token,
               %{"accept_terms" => true, "source" => %{"page" => "/app" <> <<0xFF>>}, "attribution" => %{"consent" => true}},
               %{ip_address: "203.0.113.9", user_agent: "Mozilla/5.0 test"}
             )

    assert Repo.get_by(Account, email: "ads6@gmail.com")
    assert [job] = all_enqueued(worker: MetaConversionSender)
    event = hd(job.args["events"])
    assert event["event_source_url"] == "http://localhost:4000/"
  end

  test "a pixel id that is not a number is treated as not configured" do
    configure(%{"meta_pixel_id" => "123/../../me", "meta_capi_access_token" => "EAAB-token-0123456789"})
    assert StabileoMarketing.Conversions.credentials() == {:error, :not_configured}
    assert {:ok, _} = sign_up("ads7@example.invalid", %{"attribution" => %{"consent" => true}})
    assert all_enqueued(worker: MetaConversionSender) == []
  end
end
