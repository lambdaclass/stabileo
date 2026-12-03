defmodule StabileoMarketing.Spend do
  @moduledoc """
  What ads cost (`ad_spend`), from Meta's API, a CSV exported from Ads Manager, or typed by an
  admin. A line that spans days counts toward a window in proportion to the days it shares
  with it.
  """

  import Ecto.Query

  alias StabileoMarketing.SpendCsv
  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.{Account, AdSpend}

  @line_fields [:source, :channel, :campaign, :ad_set, :ad, :day_from, :day_to, :currency, :ad_external_id]
  @source_rank %{"meta_api" => 0, "import" => 1, "manual" => 2}
  @labels [campaign_external_id: :campaign, ad_set_external_id: :ad_set, ad_external_id: :ad]

  def list(params) do
    AdSpend
    |> filter(:source, params["source"])
    |> filter(:channel, params["channel"])
    |> filter(:campaign, params["search"])
    |> Listing.paginate(params, [:day_from, :amount, :campaign, :inserted_at], :day_from, default_dir: :desc)
  end

  def get(id) do
    with {:ok, uuid} <- Ecto.UUID.cast(id),
         %AdSpend{} = spend <- Repo.get(AdSpend, uuid) do
      {:ok, spend}
    else
      _ -> {:error, :not_found}
    end
  end

  def create(%Account{} = admin, attrs) do
    %AdSpend{created_by_id: admin.id}
    |> AdSpend.changeset(Map.put(attrs, "source", "manual"))
    |> Repo.insert()
  end

  def delete(%AdSpend{} = spend), do: Repo.delete(spend)

  @doc """
  Lines from an Ads Manager export; each replaces the same line from an earlier import. Rows of
  one file that share names, span and currency are added up.
  """
  def import_csv(%Account{} = admin, text, channel) do
    with {:ok, lines} <- SpendCsv.parse(text) do
      lines
      |> sum_same_lines()
      |> Enum.map(&Map.merge(&1, %{source: "import", channel: channel, created_by_id: admin.id}))
      |> upsert_lines()
    end
  end

  defp sum_same_lines(lines) do
    lines
    |> Enum.group_by(&Map.delete(&1, :amount), & &1.amount)
    |> Enum.map(fn {line, amounts} -> Map.put(line, :amount, Enum.reduce(amounts, &Decimal.add/2)) end)
    |> Enum.sort_by(&{Date.to_iso8601(&1.day_from), &1.campaign, &1.ad_set, &1.ad})
  end

  @doc "Writes lines, each replacing the one with the same source, level, span and currency."
  def upsert_lines(lines) do
    Repo.transaction(fn -> Enum.reduce(lines, 0, &count_upsert/2) end)
  end

  @doc """
  Makes `lines` the only spend `source` has for `channel` inside the window, in one transaction:
  a line the platform no longer reports is gone, and nothing changes if a line is refused. Older
  lines of a campaign, ad set or ad that was renamed take its new name.
  """
  def replace_window(source, channel, %Date.Range{first: first, last: last}, lines) do
    Repo.transaction(fn ->
      from(s in AdSpend,
        where: s.source == ^source and s.channel == ^channel and s.day_from >= ^first and s.day_to <= ^last
      )
      |> Repo.delete_all()

      written =
        lines
        |> Enum.map(&Map.merge(&1, %{source: source, channel: channel}))
        |> Enum.reduce(0, &count_upsert/2)

      Enum.each(@labels, &relabel(source, channel, lines, &1))
      written
    end)
  end

  defp relabel(source, channel, lines, {id_field, name_field}) do
    lines
    |> Map.new(&{Map.get(&1, id_field, ""), &1 |> Map.get(name_field, "") |> String.trim()})
    |> Map.delete("")
    |> Enum.each(fn {id, name} ->
      from(s in AdSpend,
        where: s.source == ^source and s.channel == ^channel,
        where: field(s, ^id_field) == ^id and field(s, ^name_field) != ^name
      )
      |> Repo.update_all(set: [{name_field, name}, {:updated_at, DateTime.truncate(DateTime.utc_now(), :second)}])
    end)
  end

  defp count_upsert(line, n) do
    case upsert_line(line) do
      {:ok, _} -> n + 1
      {:error, changeset} -> Repo.rollback(changeset)
    end
  end

  defp upsert_line(line) do
    %AdSpend{created_by_id: line[:created_by_id]}
    |> AdSpend.changeset(Map.delete(line, :created_by_id))
    |> Repo.insert(on_conflict: {:replace, [:amount, :updated_at]}, conflict_target: @line_fields)
  end

  @doc """
  Spend inside the window, prorated: `[%{channel, campaign, ad_set, ad, currency, amount}]`,
  `ad_set`/`ad` empty for spend recorded above that level. A campaign's day counts once: where
  several sources recorded it, the platform's own figures win over an import, and an import over
  what was typed.
  """
  def in_window(%Date.Range{first: first, last: last}) do
    spans =
      from(s in AdSpend, where: s.day_from <= ^last and s.day_to >= ^first)
      |> Repo.all()
      |> Enum.map(&{&1, Date.range(max_date(&1.day_from, first), min_date(&1.day_to, last))})

    best =
      for {s, days} <- spans, day <- days, reduce: %{} do
        acc -> Map.update(acc, campaign_day(s, day), rank(s), &min(&1, rank(s)))
      end

    Enum.flat_map(spans, fn {s, days} ->
      span = Date.diff(s.day_to, s.day_from) + 1

      case Enum.count(days, &(Map.fetch!(best, campaign_day(s, &1)) == rank(s))) do
        0 -> []
        ^span -> [counted(s, s.amount)]
        kept -> [counted(s, Decimal.div(Decimal.mult(s.amount, kept), span))]
      end
    end)
  end

  defp campaign_day(s, day), do: {s.channel, s.campaign |> String.trim() |> String.downcase(), day}
  defp rank(s), do: Map.fetch!(@source_rank, s.source)
  defp counted(s, amount), do: Map.take(s, [:channel, :campaign, :ad_set, :ad, :currency]) |> Map.put(:amount, amount)

  defp min_date(a, b), do: if(Date.compare(a, b) == :gt, do: b, else: a)
  defp max_date(a, b), do: if(Date.compare(a, b) == :lt, do: b, else: a)

  defp filter(query, _field, value) when value in [nil, ""], do: query
  defp filter(query, _field, value) when not is_binary(value), do: query
  defp filter(query, :source, value), do: where(query, [s], s.source == ^value)
  defp filter(query, :channel, value), do: where(query, [s], s.channel == ^value)

  defp filter(query, :campaign, value) do
    pattern = "%" <> String.replace(String.trim(value), ~r/[\\%_]/, "\\\\\\0") <> "%"
    where(query, [s], ilike(s.campaign, ^pattern) or ilike(s.ad_set, ^pattern) or ilike(s.ad, ^pattern))
  end
end
