defmodule StabileoMarketing.Controllers.TrackingControllerTest do
  use StabileoMarketing.ConnCase, async: false

  test "GET /tracking answers only the public ids, cacheable, without a session" do
    configure(%{
      "meta_pixel_id" => "123456789",
      "gtm_container_id" => "GTM-ABC123",
      "meta_capi_access_token" => "EAAB-capi-token-0123456789",
      "tiktok_pixel_id" => "CTESTPIXEL0123456789",
      "tiktok_events_access_token" => "tt-token-0123456789",
      "x_pixel_id" => "oka17",
      "x_conversions_access_token" => "x-token-0123456789",
      "x_sign_up_event_id" => "ol288"
    })

    conn = request(:get, "/tracking")

    assert json_body(conn, 200) == %{
             "data" => %{
               "meta_pixel_id" => "123456789",
               "gtm_container_id" => "GTM-ABC123",
               "tiktok_pixel_id" => "CTESTPIXEL0123456789",
               "x_pixel_id" => "oka17",
               "x_sign_up_event_id" => "tw-oka17-ol288",
               "x_first_save_event_id" => nil,
               "x_activation_event_id" => nil
             }
           }

    assert get_resp_header(conn, "cache-control") == ["public, max-age=300"]
  end

  test "GET /tracking with nothing saved answers nulls" do
    assert request(:get, "/tracking") |> json_body(200) == %{
             "data" => %{
               "meta_pixel_id" => nil,
               "gtm_container_id" => nil,
               "tiktok_pixel_id" => nil,
               "x_pixel_id" => nil,
               "x_sign_up_event_id" => nil,
               "x_first_save_event_id" => nil,
               "x_activation_event_id" => nil
             }
           }
  end
end
