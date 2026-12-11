defmodule StabileoAuth.Geo.DbIp do
  @moduledoc """
  Fetches DB-IP's free edition (CC BY 4.0: the admin site credits it) for `locus`. DB-IP publishes
  one file per month under that month's name, so a daily check fetches only when the month turns,
  and early in a month whose file is not out yet it keeps the previous one.
  """

  @behaviour :locus_custom_fetcher

  @base "https://download.db-ip.com/free"
  @timeout 300_000

  @impl true
  def description(edition),
    do: %{
      database_is_stored_remotely: true,
      database_is_fetched_from: url(edition, Date.utc_today())
    }

  @impl true
  def fetch(edition), do: fetch_first(urls(edition))

  @impl true
  def conditionally_fetch(edition, {:depending_on, %{fetched_from: previous}}) do
    case Enum.take_while(urls(edition), &(&1 != previous)) do
      [] -> :dismissed
      newer -> with({:error, _} <- fetch_first(newer), do: :dismissed)
    end
  end

  @doc false
  def url(edition, %Date{year: year, month: month}),
    do: "#{@base}/#{edition}-#{year}-#{String.pad_leading("#{month}", 2, "0")}.mmdb.gz"

  defp urls(edition) do
    today = Date.utc_today()
    [url(edition, today), url(edition, Date.add(Date.beginning_of_month(today), -1))]
  end

  defp fetch_first([]), do: {:error, :not_published}

  defp fetch_first([url | rest]) do
    case download(url) do
      {:ok, content} ->
        {:fetched,
         %{
           format: :gzipped_mmdb,
           content: content,
           metadata: %{fetched_from: url, modified_on: :unknown}
         }}

      {:error, 404} ->
        fetch_first(rest)

      {:error, reason} ->
        {:error, reason}
    end
  end

  defp download(url) do
    case :httpc.request(:get, {to_charlist(url), []}, http_opts(), body_format: :binary) do
      {:ok, {{_version, 200, _reason}, _headers, body}} -> {:ok, body}
      {:ok, {{_version, status, _reason}, _headers, _body}} -> {:error, status}
      {:error, reason} -> {:error, reason}
    end
  end

  defp http_opts do
    [
      timeout: @timeout,
      connect_timeout: 10_000,
      autoredirect: false,
      ssl: [
        verify: :verify_peer,
        cacerts: :public_key.cacerts_get(),
        depth: 3,
        customize_hostname_check: [match_fun: :public_key.pkix_verify_hostname_match_fun(:https)]
      ]
    ]
  end
end
