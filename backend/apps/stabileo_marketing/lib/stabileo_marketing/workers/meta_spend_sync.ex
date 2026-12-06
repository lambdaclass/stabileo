defmodule StabileoMarketing.Workers.MetaSpendSync do
  @moduledoc """
  Copies what each Meta ad spent per day over the last `days` (30 by default) into `ad_spend`,
  with how often it was shown and the clicks on its link, replacing the days it already had: Meta revises recent days. The window is read month by
  month and written only when every page of it arrived. Runs daily in production and on demand
  anywhere, one sync at a time; the outcome is kept in the `meta_ad_spend_sync` setting for the
  admin site.

  When Meta refuses for calling too often the job is not retried, and no sync calls Meta again
  until the wait it asked for is over: calling during the wait makes it longer.
  """

  use Oban.Worker, queue: :ad_spend, max_attempts: 3, unique: [period: :infinity, fields: [:worker], states: :incomplete]

  alias StabileoMarketing.{Configs, Days, HttpClient, Spend}
  alias StabileoRepo.SystemSettings
  alias StabileoUtils.BuildInfo

  @graph_api "https://graph.facebook.com/v24.0"
  @status_key "meta_ad_spend_sync"
  @fields "campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,spend,impressions,inline_link_clicks,account_currency,date_start,date_stop"
  @max_pages_per_month 1000
  @default_wait_minutes 60

  def status_key, do: @status_key

  @impl Oban.Worker
  def perform(%Oban.Job{args: args}) do
    days = args |> Map.get("days", 30) |> min(400) |> max(1)

    cond do
      args["scheduled"] == true and BuildInfo.environment() != "production" -> {:cancel, :not_production}
      waiting?(SystemSettings.get(@status_key), DateTime.utc_now()) -> {:cancel, :rate_limited}
      true -> run(days)
    end
  end

  defp run(days) do
    case Configs.meta_ads_credentials() do
      {:ok, account_id, token} -> sync(account_id, token, days)
      {:error, :not_configured} -> {:cancel, :not_configured}
    end
  end

  defp waiting?(%{"rate_limited" => true, "retry_at" => retry_at}, now) when is_binary(retry_at) do
    case DateTime.from_iso8601(retry_at) do
      {:ok, at, _offset} -> DateTime.compare(now, at) == :lt
      _ -> false
    end
  end

  defp waiting?(_status, _now), do: false

  defp sync(account_id, token, days) do
    today = Days.today()
    window = Date.range(Date.add(today, -(days - 1)), today)

    with {:ok, rows} <- fetch_window(account_id, token, window),
         {:ok, written} <- Spend.replace_window("meta_api", "meta", window, Enum.flat_map(rows, &line/1)) do
      record(%{"ok" => true, "lines" => written, "days" => days})
      :ok
    else
      {:error, {:rate_limited, minutes, message}} ->
        wait = minutes || @default_wait_minutes
        retry_at = DateTime.utc_now() |> DateTime.add(wait * 60) |> DateTime.truncate(:second) |> DateTime.to_iso8601()
        record(%{"ok" => false, "error" => message, "rate_limited" => true, "retry_after_minutes" => wait, "retry_at" => retry_at})
        {:cancel, :rate_limited}

      {:error, {:http_error, status, _message} = reason} when status in 400..499 ->
        record(%{"ok" => false, "error" => describe(reason)})
        {:cancel, reason}

      {:error, reason} ->
        record(%{"ok" => false, "error" => describe(reason)})
        {:error, reason}
    end
  end

  defp fetch_window(account_id, token, window) do
    window
    |> months()
    |> Enum.reduce_while({:ok, []}, fn month, {:ok, acc} ->
      case fetch(month_url(account_id, month), token, [], @max_pages_per_month) do
        {:ok, rows} -> {:cont, {:ok, acc ++ rows}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
  end

  defp months(%Date.Range{first: first, last: last}) do
    first |> Stream.unfold(&next_month(&1, last)) |> Enum.to_list()
  end

  defp next_month(from, last) do
    if Date.compare(from, last) != :gt do
      to = Enum.min([Date.end_of_month(from), last], Date)
      {{from, to}, Date.add(to, 1)}
    end
  end

  defp month_url(account_id, {from, to}) do
    query =
      URI.encode_query(%{
        "level" => "ad",
        "time_increment" => "1",
        "fields" => @fields,
        "time_range" => Jason.encode!(%{since: Date.to_iso8601(from), until: Date.to_iso8601(to)}),
        "limit" => "500"
      })

    "#{@graph_api}/act_#{account_id}/insights?#{query}"
  end

  defp fetch(_url, _token, _acc, 0), do: {:error, :too_many_pages}

  defp fetch(url, token, acc, pages) do
    case HttpClient.get_json(url, [{"Authorization", "Bearer #{token}"}]) do
      {:ok, %{"data" => data} = body} when is_list(data) ->
        case get_in(body, ["paging", "next"]) do
          next when is_binary(next) -> fetch(next, token, acc ++ data, pages - 1)
          _ -> {:ok, acc ++ data}
        end

      {:ok, _other} ->
        {:error, :invalid_response}

      {:error, reason} ->
        {:error, reason}
    end
  end

  defp line(%{"campaign_name" => campaign, "spend" => spend, "date_start" => from, "date_stop" => to} = row)
       when is_binary(campaign) do
    with {amount, ""} <- Decimal.parse(to_string(spend)),
         false <- Decimal.equal?(amount, 0),
         {:ok, day_from} <- Date.from_iso8601(from),
         {:ok, day_to} <- Date.from_iso8601(to) do
      [
        %{
          campaign: campaign,
          ad_set: row["adset_name"] || "",
          ad: row["ad_name"] || "",
          campaign_external_id: external_id(row["campaign_id"]),
          ad_set_external_id: external_id(row["adset_id"]),
          ad_external_id: external_id(row["ad_id"]),
          day_from: day_from,
          day_to: day_to,
          amount: Decimal.round(amount, 2),
          currency: row["account_currency"] || "USD",
          impressions: whole(row["impressions"]),
          clicks: whole(row["inline_link_clicks"])
        }
      ]
    else
      _ -> []
    end
  end

  defp line(_row), do: []

  # Meta leaves a count out of a row when it is zero.
  defp whole(nil), do: 0

  defp whole(value) do
    case Integer.parse(to_string(value)) do
      {n, _rest} when n >= 0 -> n
      _ -> 0
    end
  end

  defp external_id(nil), do: ""
  defp external_id(id), do: to_string(id)

  defp record(outcome) do
    at = DateTime.utc_now() |> DateTime.truncate(:second) |> DateTime.to_iso8601()
    SystemSettings.set(@status_key, Map.put(outcome, "at", at), "Last Meta ad spend sync")
  end

  defp describe({:http_error, status, message}), do: "HTTP #{status}: #{message}"
  defp describe(:too_many_pages), do: "Meta returned more pages than a sync reads; nothing was saved"
  defp describe(%Ecto.Changeset{} = changeset), do: inspect(changeset.errors)
  defp describe(reason), do: inspect(reason)
end
