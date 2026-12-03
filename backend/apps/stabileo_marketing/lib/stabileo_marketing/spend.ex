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

  @line_fields [:source, :channel, :campaign, :ad_set, :ad, :day_from, :day_to, :currency]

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

  @doc "Lines from an Ads Manager export; each replaces the same line from an earlier import."
  def import_csv(%Account{} = admin, text, channel) do
    with {:ok, lines} <- SpendCsv.parse(text) do
      lines
      |> Enum.map(&Map.merge(&1, %{source: "import", channel: channel, created_by_id: admin.id}))
      |> upsert_lines()
    end
  end

  @doc "Writes lines, each replacing the one with the same source, level, span and currency."
  def upsert_lines(lines) do
    Repo.transaction(fn -> Enum.reduce(lines, 0, &count_upsert/2) end)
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
  `ad_set`/`ad` empty for spend recorded above that level.
  """
  def in_window(%Date.Range{first: first, last: last}) do
    from(s in AdSpend, where: s.day_from <= ^last and s.day_to >= ^first)
    |> Repo.all()
    |> Enum.map(fn s ->
      span = Date.diff(s.day_to, s.day_from) + 1
      shared = Date.diff(min_date(s.day_to, last), max_date(s.day_from, first)) + 1
      amount = if shared == span, do: s.amount, else: Decimal.div(Decimal.mult(s.amount, shared), span)
      Map.take(s, [:channel, :campaign, :ad_set, :ad, :currency]) |> Map.put(:amount, amount)
    end)
  end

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
