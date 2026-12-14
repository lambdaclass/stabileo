defmodule StabileoMarketing.Controllers.Admin.SpendController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.AdminAudit
  alias StabileoMarketing.{Configs, Spend}
  alias StabileoMarketing.Workers.MetaSpendSync
  alias StabileoRepo.Schemas.AdSpend

  def index(conn, params) do
    {rows, meta} = Spend.list(params)
    json(conn, %{data: Enum.map(rows, &spend_json/1), meta: meta})
  end

  def create(conn, params) do
    admin = conn.assigns.current_account

    with {:ok, spend} <- AdminAudit.run(admin, "ad_spend.create", fn -> do_create(admin, params) end) do
      conn |> put_status(201) |> json(%{data: spend_json(spend)})
    end
  end

  def delete(conn, %{"id" => id}) do
    with {:ok, spend} <- Spend.get(id),
         {:ok, deleted} <-
           AdminAudit.run(conn.assigns.current_account, "ad_spend.delete", fn -> do_delete(spend) end) do
      json(conn, %{data: spend_json(deleted)})
    end
  end

  def import(conn, params) do
    admin = conn.assigns.current_account
    channel = if params["channel"] in AdSpend.channels(), do: params["channel"], else: "meta"

    with {:ok, lines} <-
           AdminAudit.run(admin, "ad_spend.import", fn -> do_import(admin, params["csv"], channel) end) do
      json(conn, %{data: %{lines: lines}})
    end
  end

  def sync(conn, params) do
    days = params |> Map.get("days", "30") |> to_string() |> Integer.parse()

    with {:ok, _account, _token} <- configured(),
         {n, ""} when n in 1..400 <- days,
         {:ok, _job} <- %{"days" => n} |> MetaSpendSync.new() |> Oban.insert() do
      conn |> put_status(202) |> json(%{data: %{queued: true, days: n}})
    else
      {:error, :not_configured} -> {:error, {:validation, %{meta_ads: ["META_ADS_ACCOUNT_ID and a token are not set"]}}}
      {:error, reason} -> {:error, reason}
      _ -> {:error, {:validation, %{days: ["must be a whole number from 1 to 400"]}}}
    end
  end

  defp configured, do: Configs.meta_ads_credentials()

  defp do_create(admin, params) do
    with {:ok, spend} <- Spend.create(admin, params),
         do: {:ok, spend, {"ad_spend", spend.id}, %{campaign: spend.campaign, amount: Decimal.to_string(spend.amount), currency: spend.currency}}
  end

  defp do_delete(spend) do
    with {:ok, deleted} <- Spend.delete(spend),
         do: {:ok, deleted, {"ad_spend", deleted.id}, %{campaign: deleted.campaign, amount: Decimal.to_string(deleted.amount), currency: deleted.currency}}
  end

  defp do_import(admin, csv, channel) do
    with {:ok, lines} <- Spend.import_csv(admin, csv, channel),
         do: {:ok, lines, nil, %{lines: lines, channel: channel}}
  end

  defp spend_json(s) do
    %{
      id: s.id,
      source: s.source,
      channel: s.channel,
      campaign: s.campaign,
      ad_set: blank(s.ad_set),
      ad: blank(s.ad),
      day_from: s.day_from,
      day_to: s.day_to,
      amount: s.amount,
      currency: s.currency,
      impressions: s.impressions,
      clicks: s.clicks,
      inserted_at: s.inserted_at
    }
  end

  defp blank(""), do: nil
  defp blank(value), do: value
end
