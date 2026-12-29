defmodule StabileoMarketing.Workers.XConversionSender do
  @moduledoc "The token is read at send time and never kept in the job's args."

  use Oban.Worker, queue: :ad_conversions, max_attempts: 5

  alias StabileoMarketing.{Conversions, HttpClient}

  @ads_api "https://ads-api.x.com/12"

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"conversions" => conversions}}) do
    case Conversions.x_credentials() do
      {:ok, pixel_id, token} ->
        "#{@ads_api}/measurement/conversions/#{pixel_id}"
        |> HttpClient.post_json([{"X-Pixel-Token", token}], %{conversions: conversions})
        |> handle_response()

      {:error, :not_configured} ->
        {:cancel, :not_configured}
    end
  end

  defp handle_response({:ok, _body}), do: :ok

  defp handle_response({:error, {:http_error, status, _message} = reason})
       when status in 400..499 and status != 429,
       do: {:cancel, reason}

  defp handle_response({:error, reason}), do: {:error, reason}
end
