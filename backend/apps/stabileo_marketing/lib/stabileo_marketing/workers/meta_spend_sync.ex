defmodule StabileoMarketing.Workers.MetaSpendSync do
  @moduledoc """
  Copies what each Meta ad spent per day over the last `days` (30 by default) into `ad_spend`,
  replacing the days it already had: Meta revises recent days. Runs daily and on demand; the
  outcome is kept in the `meta_ad_spend_sync` setting for the admin site.
  """

  use Oban.Worker, queue: :ad_spend, max_attempts: 3, unique: [period: 120]

  alias StabileoMarketing.{Configs, Days, HttpClient, Spend}
  alias StabileoRepo.SystemSettings

  @graph_api "https://graph.facebook.com/v24.0"
  @status_key "meta_ad_spend_sync"
  @fields "campaign_name,adset_name,ad_name,spend,account_currency,date_start,date_stop"
  @max_pages 50

  def status_key, do: @status_key

  @impl Oban.Worker
  def perform(%Oban.Job{args: args}) do
    days = args |> Map.get("days", 30) |> min(400) |> max(1)

    case Configs.meta_ads_credentials() do
      {:ok, account_id, token} -> sync(account_id, token, days)
      {:error, :not_configured} -> {:cancel, :not_configured}
    end
  end

  defp sync(account_id, token, days) do
    today = Days.today()
    range = %{since: Date.to_iso8601(Date.add(today, -(days - 1))), until: Date.to_iso8601(today)}

    query =
      URI.encode_query(%{
        "level" => "ad",
        "time_increment" => "1",
        "fields" => @fields,
        "time_range" => Jason.encode!(range),
        "limit" => "500"
      })

    with {:ok, rows} <- fetch("#{@graph_api}/act_#{account_id}/insights?#{query}", token, [], @max_pages),
         {:ok, written} <- rows |> Enum.flat_map(&line/1) |> Spend.upsert_lines() do
      record(%{"ok" => true, "lines" => written, "days" => days})
      :ok
    else
      {:error, reason} ->
        record(%{"ok" => false, "error" => describe(reason)})
        {:error, reason}
    end
  end

  defp fetch(_url, _token, acc, 0), do: {:ok, acc}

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
          source: "meta_api",
          channel: "meta",
          campaign: campaign,
          ad_set: row["adset_name"] || "",
          ad: row["ad_name"] || "",
          day_from: day_from,
          day_to: day_to,
          amount: Decimal.round(amount, 2),
          currency: row["account_currency"] || "USD"
        }
      ]
    else
      _ -> []
    end
  end

  defp line(_row), do: []

  defp record(outcome) do
    at = DateTime.utc_now() |> DateTime.truncate(:second) |> DateTime.to_iso8601()
    SystemSettings.set(@status_key, Map.put(outcome, "at", at), "Last Meta ad spend sync")
  end

  defp describe({:http_error, status, message}), do: "HTTP #{status}: #{message}"
  defp describe(%Ecto.Changeset{} = changeset), do: inspect(changeset.errors)
  defp describe(reason), do: inspect(reason)
end
