defmodule StabileoMarketing.Workers.XConversionSenderTest do
  use StabileoMarketing.ConnCase, async: false

  alias StabileoMarketing.Workers.XConversionSender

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

  @conversion %{"event_id" => "tw-oka17-ol288", "conversion_id" => @account_hash, "conversion_time" => "2026-12-10T12:34:56.000Z"}
  @settings %{"x_pixel_id" => "oka17", "x_conversions_access_token" => "x-token-0123456789"}

  test "posts the conversions to the pixel's endpoint with the token in the header" do
    configure(@settings)

    HttpStub.stub([
      {"ads-api.x.com/12/measurement/conversions/oka17", {:ok, %{"data" => %{"conversions_processed" => 1}}}}
    ])

    assert :ok = perform_job(XConversionSender, %{"conversions" => [@conversion]})

    assert [request] = HttpStub.requests()
    assert request.method == :post
    assert request.url == "https://ads-api.x.com/12/measurement/conversions/oka17"
    assert request.headers == [{"X-Pixel-Token", "x-token-0123456789"}]
    assert request.body == %{conversions: [@conversion]}
  end

  test "a rejected request is cancelled, too many calls and a server error retried" do
    configure(@settings)

    HttpStub.stub([{"conversions", {:error, {:http_error, 400, "INVALID_PARAMETER"}}}])
    assert {:cancel, {:http_error, 400, "INVALID_PARAMETER"}} = perform_job(XConversionSender, %{"conversions" => [@conversion]})

    HttpStub.stub([{"conversions", {:error, {:rate_limited, nil, "TOO_MANY_REQUESTS"}}}])
    assert {:error, {:rate_limited, nil, "TOO_MANY_REQUESTS"}} = perform_job(XConversionSender, %{"conversions" => [@conversion]})

    HttpStub.stub([{"conversions", {:error, {:http_error, 503, "OVER_CAPACITY"}}}])
    assert {:error, {:http_error, 503, "OVER_CAPACITY"}} = perform_job(XConversionSender, %{"conversions" => [@conversion]})
  end

  test "without credentials, or with a pixel id that is not one, the job is cancelled and nothing is sent" do
    assert {:cancel, :not_configured} = perform_job(XConversionSender, %{"conversions" => [@conversion]})

    configure(%{@settings | "x_pixel_id" => "oka17/../me"})
    assert {:cancel, :not_configured} = perform_job(XConversionSender, %{"conversions" => [@conversion]})
    assert HttpStub.requests() == []
  end
end
