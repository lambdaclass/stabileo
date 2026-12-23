defmodule StabileoMarketing.Workers.TikTokConversionSenderTest do
  use StabileoMarketing.ConnCase, async: false

  alias StabileoMarketing.Workers.TikTokConversionSender

  @account_id "5b1c7a2e-0000-4000-8000-000000000001"
  @account_hash :crypto.hash(:sha256, @account_id) |> Base.encode16(case: :lower)

  setup do
    account = StabileoRepo.Factory.insert(:account, email: "sender@example.invalid")

    StabileoRepo.Repo.update_all(
      Ecto.Query.from(a in StabileoRepo.Schemas.Account, where: a.id == ^account.id),
      set: [id: @account_id]
    )

    :ok
  end

  @event %{"event" => "CompleteRegistration", "event_id" => @account_hash, "event_time" => 1_765_324_800}
  @settings %{"tiktok_pixel_id" => "CTESTPIXEL0123456789", "tiktok_events_access_token" => "tt-token-0123456789"}

  test "posts the events for the pixel with the token in the header and the test code" do
    configure(Map.put(@settings, "tiktok_test_event_code", "TEST123"))
    HttpStub.stub([{"business-api.tiktok.com/open_api/v1.3/event/track/", {:ok, %{"code" => 0, "message" => "OK"}}}])

    assert :ok = perform_job(TikTokConversionSender, %{"events" => [@event]})

    assert [request] = HttpStub.requests()
    assert request.method == :post
    assert request.headers == [{"Access-Token", "tt-token-0123456789"}]

    assert request.body == %{
             event_source: "web",
             event_source_id: "CTESTPIXEL0123456789",
             data: [@event],
             test_event_code: "TEST123"
           }
  end

  test "without a test code none is sent, and a partial success counts as sent" do
    configure(@settings)
    HttpStub.stub([{"event/track", {:ok, %{"code" => 20_001, "message" => "partial"}}}])

    assert :ok = perform_job(TikTokConversionSender, %{"events" => [@event]})

    assert [request] = HttpStub.requests()
    refute Map.has_key?(request.body, :test_event_code)
  end

  test "a refusal in the body is cancelled, too many calls and TikTok's own failures are retried" do
    configure(@settings)

    HttpStub.stub([{"event/track", {:ok, %{"code" => 40_002, "message" => "No permission to operate pixel code"}}}])

    assert {:cancel, {:tiktok_error, 40_002, "No permission to operate pixel code"}} =
             perform_job(TikTokConversionSender, %{"events" => [@event]})

    HttpStub.stub([{"event/track", {:ok, %{"code" => 40_100, "message" => "Too many requests"}}}])
    assert {:error, {:tiktok_error, 40_100, "Too many requests"}} = perform_job(TikTokConversionSender, %{"events" => [@event]})

    HttpStub.stub([{"event/track", {:ok, %{"code" => 50_000, "message" => "System error"}}}])
    assert {:error, {:tiktok_error, 50_000, "System error"}} = perform_job(TikTokConversionSender, %{"events" => [@event]})

    HttpStub.stub([{"event/track", {:ok, %{"unexpected" => true}}}])
    assert {:error, :invalid_response} = perform_job(TikTokConversionSender, %{"events" => [@event]})
  end

  test "a rejected request is cancelled, a server error retried" do
    configure(@settings)

    HttpStub.stub([{"event/track", {:error, {:http_error, 401, "Unauthorized"}}}])
    assert {:cancel, {:http_error, 401, "Unauthorized"}} = perform_job(TikTokConversionSender, %{"events" => [@event]})

    HttpStub.stub([{"event/track", {:error, {:http_error, 503, "busy"}}}])
    assert {:error, {:http_error, 503, "busy"}} = perform_job(TikTokConversionSender, %{"events" => [@event]})
  end

  test "without credentials, or with a pixel code that is not one, the job is cancelled and nothing is sent" do
    assert {:cancel, :not_configured} = perform_job(TikTokConversionSender, %{"events" => [@event]})

    configure(%{@settings | "tiktok_pixel_id" => "C123/../../me"})
    assert {:cancel, :not_configured} = perform_job(TikTokConversionSender, %{"events" => [@event]})
    assert HttpStub.requests() == []
  end
end
