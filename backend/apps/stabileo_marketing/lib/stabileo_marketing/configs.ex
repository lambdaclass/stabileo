defmodule StabileoMarketing.Configs do
  @moduledoc "Deploy secrets (`META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN`, …); a blank or malformed one is absent."

  @x_events %{sign_up: :x_sign_up_event_id, first_save: :x_first_save_event_id, activation: :x_activation_event_id}

  def meta_pixel_id, do: env(:meta_pixel_id)
  def meta_capi_access_token, do: env(:meta_capi_access_token)
  def meta_capi_test_event_code, do: env(:meta_capi_test_event_code)
  def gtm_container_id, do: env(:gtm_container_id)
  def meta_ads_account_id, do: env(:meta_ads_account_id)
  def meta_ads_access_token, do: env(:meta_ads_access_token) || meta_capi_access_token()

  def tiktok_pixel_id, do: matching(env(:tiktok_pixel_id), ~r/\A[A-Za-z0-9]{6,64}\z/)
  def tiktok_events_access_token, do: env(:tiktok_events_access_token)
  def tiktok_test_event_code, do: env(:tiktok_test_event_code)

  def x_pixel_id, do: matching(env(:x_pixel_id), ~r/\A[a-z0-9]{2,32}\z/)
  def x_conversions_access_token, do: env(:x_conversions_access_token)

  @doc "`tw-<pixel>-<event>`, as the pixel and the Conversions API both take it; the setting may be the event's part alone."
  def x_event_id(kind) when is_map_key(@x_events, kind) do
    with pixel_id when is_binary(pixel_id) <- x_pixel_id(),
         value when is_binary(value) <- env(@x_events[kind]),
         event when is_binary(event) <- matching(String.replace_prefix(value, "tw-#{pixel_id}-", ""), ~r/\A[a-z0-9]{2,32}\z/) do
      "tw-#{pixel_id}-#{event}"
    else
      _ -> nil
    end
  end

  def x_event_id(_kind), do: nil

  @doc "The ad account and a token that can read it, for spend; the conversions token when no other is set."
  def meta_ads_credentials do
    case {meta_ads_account_id(), meta_ads_access_token()} do
      {id, token} when is_binary(id) and is_binary(token) -> {:ok, String.replace_prefix(id, "act_", ""), token}
      _ -> {:error, :not_configured}
    end
  end

  def public do
    %{
      meta_pixel_id: meta_pixel_id(),
      gtm_container_id: gtm_container_id(),
      tiktok_pixel_id: tiktok_pixel_id(),
      x_pixel_id: x_pixel_id(),
      x_sign_up_event_id: x_event_id(:sign_up),
      x_first_save_event_id: x_event_id(:first_save),
      x_activation_event_id: x_event_id(:activation)
    }
  end

  def admin_view do
    %{
      meta_pixel_id: meta_pixel_id(),
      gtm_container_id: gtm_container_id(),
      meta_capi_access_token: meta_capi_access_token() != nil,
      meta_capi_test_event_code: meta_capi_test_event_code(),
      meta_ads_account_id: meta_ads_account_id(),
      meta_ads_access_token: env(:meta_ads_access_token) != nil,
      tiktok_pixel_id: tiktok_pixel_id(),
      tiktok_events_access_token: tiktok_events_access_token() != nil,
      tiktok_test_event_code: tiktok_test_event_code(),
      x_pixel_id: x_pixel_id(),
      x_conversions_access_token: x_conversions_access_token() != nil,
      x_sign_up_event_id: x_event_id(:sign_up),
      x_first_save_event_id: x_event_id(:first_save),
      x_activation_event_id: x_event_id(:activation)
    }
  end

  defp matching(value, pattern) when is_binary(value), do: if(value =~ pattern, do: value)
  defp matching(_value, _pattern), do: nil

  defp env(key) do
    case Application.get_env(:stabileo_marketing, key) do
      value when is_binary(value) -> if String.trim(value) == "", do: nil, else: String.trim(value)
      _ -> nil
    end
  end
end
