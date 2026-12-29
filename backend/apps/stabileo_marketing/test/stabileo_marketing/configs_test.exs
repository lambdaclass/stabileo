defmodule StabileoMarketing.ConfigsTest do
  use StabileoMarketing.ConnCase, async: false

  alias StabileoMarketing.Configs

  test "reads the deploy secrets, trimmed, and treats a blank one as absent" do
    configure(%{
      "meta_pixel_id" => " 123456789 ",
      "gtm_container_id" => "GTM-ABC1234",
      "meta_capi_access_token" => "EAAB-capi-token-0123456789",
      "meta_capi_test_event_code" => "  "
    })

    assert Configs.public() == %{
             meta_pixel_id: "123456789",
             gtm_container_id: "GTM-ABC1234",
             tiktok_pixel_id: nil,
             x_pixel_id: nil,
             x_sign_up_event_id: nil,
             x_first_save_event_id: nil,
             x_activation_event_id: nil
           }

    assert Configs.meta_capi_access_token() == "EAAB-capi-token-0123456789"
    assert Configs.meta_capi_test_event_code() == nil
  end

  test "the admin sees whether the token is set, never the token" do
    configure(%{"meta_pixel_id" => "123456789", "meta_capi_access_token" => "EAAB-capi-token-0123456789"})

    view = Configs.admin_view()

    assert view == %{
             meta_pixel_id: "123456789",
             gtm_container_id: nil,
             meta_capi_access_token: true,
             meta_capi_test_event_code: nil,
             meta_ads_account_id: nil,
             meta_ads_access_token: false,
             tiktok_pixel_id: nil,
             tiktok_events_access_token: false,
             tiktok_test_event_code: nil,
             x_pixel_id: nil,
             x_conversions_access_token: false,
             x_sign_up_event_id: nil,
             x_first_save_event_id: nil,
             x_activation_event_id: nil
           }

    refute Jason.encode!(view) =~ "EAAB"
  end

  test "the TikTok and X ids are public, their tokens only set or not, and X's events take either form" do
    configure(%{
      "tiktok_pixel_id" => " CTESTPIXEL0123456789 ",
      "tiktok_events_access_token" => "tt-token-0123456789",
      "tiktok_test_event_code" => "TEST123",
      "x_pixel_id" => "oka17",
      "x_conversions_access_token" => "x-token-0123456789",
      "x_sign_up_event_id" => "ol288",
      "x_first_save_event_id" => "tw-oka17-ol299",
      "x_activation_event_id" => "ol311"
    })

    assert %{
             tiktok_pixel_id: "CTESTPIXEL0123456789",
             x_pixel_id: "oka17",
             x_sign_up_event_id: "tw-oka17-ol288",
             x_first_save_event_id: "tw-oka17-ol299",
             x_activation_event_id: "tw-oka17-ol311"
           } = Configs.public()

    view = Configs.admin_view()
    assert {view.tiktok_events_access_token, view.tiktok_test_event_code, view.x_conversions_access_token} == {true, "TEST123", true}
    assert {view.x_sign_up_event_id, view.x_first_save_event_id, view.x_activation_event_id} == {"tw-oka17-ol288", "tw-oka17-ol299", "tw-oka17-ol311"}
    refute Jason.encode!(view) =~ "token-0123456789"
    refute Jason.encode!(Configs.public()) =~ "token-0123456789"
  end

  test "a malformed id is absent, and so is an X event of another pixel or without a pixel" do
    configure(%{"tiktok_pixel_id" => "C123/../../me", "x_pixel_id" => "oka17", "x_sign_up_event_id" => "tw-other-ol288", "x_first_save_event_id" => "ol 299"})
    assert Configs.tiktok_pixel_id() == nil
    assert Configs.x_event_id(:sign_up) == nil
    assert Configs.x_event_id(:first_save) == nil

    assert Configs.x_event_id(:return) == nil

    configure(%{"x_pixel_id" => "OKA17/..", "x_sign_up_event_id" => "ol288"})
    assert Configs.x_pixel_id() == nil
    assert Configs.x_event_id(:sign_up) == nil
  end

  test "nothing configured" do
    assert Configs.public() == %{
             meta_pixel_id: nil,
             gtm_container_id: nil,
             tiktok_pixel_id: nil,
             x_pixel_id: nil,
             x_sign_up_event_id: nil,
             x_first_save_event_id: nil,
             x_activation_event_id: nil
           }

    assert Configs.admin_view().meta_capi_access_token == false
  end
end
