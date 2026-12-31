defmodule StabileoMarketing.Workers.TikTokConversionSender do
  @moduledoc """
  The token is read at send time and never kept in the job's args. TikTok answers a refusal with
  HTTP 200 and a non-zero `code` in the body, so the body decides: 40100 (too many calls) and
  anything from its own side is retried, any other 4xxxx is cancelled.
  """

  use Oban.Worker, queue: :ad_conversions, max_attempts: 5

  alias StabileoMarketing.{Configs, Conversions, HttpClient, Suppression}

  @endpoint "https://business-api.tiktok.com/open_api/v1.3/event/track/"
  @accepted [0, 20_001]
  @rate_limited 40_100

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"events" => events}}) do
    case Suppression.sendable(:tiktok, events) do
      [] -> {:cancel, :privacy_suppressed}
      sendable -> send_configured(sendable)
    end
  end

  defp send_configured(events) do
    case Conversions.tiktok_credentials() do
      {:ok, pixel_id, token} -> send_events(pixel_id, token, events)
      {:error, :not_configured} -> {:cancel, :not_configured}
    end
  end

  defp send_events(pixel_id, token, events) do
    body = %{event_source: "web", event_source_id: pixel_id, data: events}

    body =
      case Configs.tiktok_test_event_code() do
        nil -> body
        code -> Map.put(body, :test_event_code, code)
      end

    @endpoint
    |> HttpClient.post_json([{"Access-Token", token}], body)
    |> handle_response()
  end

  defp handle_response({:ok, %{"code" => code}}) when code in @accepted, do: :ok

  defp handle_response({:ok, %{"code" => @rate_limited} = body}),
    do: {:error, {:tiktok_error, @rate_limited, body["message"]}}

  defp handle_response({:ok, %{"code" => code} = body}) when code in 40_000..49_999,
    do: {:cancel, {:tiktok_error, code, body["message"]}}

  defp handle_response({:ok, %{"code" => code} = body}), do: {:error, {:tiktok_error, code, body["message"]}}
  defp handle_response({:ok, _body}), do: {:error, :invalid_response}

  defp handle_response({:error, {:http_error, status, _message} = reason})
       when status in 400..499 and status != 429,
       do: {:cancel, reason}

  defp handle_response({:error, reason}), do: {:error, reason}
end
