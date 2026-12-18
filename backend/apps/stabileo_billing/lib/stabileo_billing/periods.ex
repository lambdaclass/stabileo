defmodule StabileoBilling.Periods do
  @moduledoc """
  A subscription's billing periods as the credit lots know them. Every lot a period grants is keyed
  `provider:subscription:start:end` (unix seconds), and a plan change adds `:change:<transaction>`, so
  a lot says which period it belongs to without a join.

  Periods are ordered by when they start. A period ends the lots of the periods that started before
  it, never one that started after: a renewal or a snapshot that arrives late cannot expire credits
  of a later period, and the late period's own credits end at once: a period already followed by
  another can no longer be spent.

  Plan changes inside a period grant what the period is owed as the plan stood after each change,
  kept at its highest: a downgrade takes nothing back, an upgrade adds the prorated difference, and
  the total is the same whatever order the changes are applied in.
  """

  import Ecto.Query

  alias StabileoAi.Ledger
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{AiBalance, AiCreditLot}

  @source "billing_subscription_period"

  def source, do: @source

  def key(provider, subscription, %DateTime{} = start, %DateTime{} = finish),
    do: "#{provider}:#{subscription}:#{DateTime.to_unix(start)}:#{DateTime.to_unix(finish)}"

  def change_key(base_key, transaction), do: base_key <> ":change:" <> transaction

  @doc "The period a lot's key names: `{start, end}`, or nil for a key of another shape."
  def decode(source_id) when is_binary(source_id) do
    with [_provider, _sub, start, finish | _rest] <- String.split(source_id, ":"),
         {start, ""} <- Integer.parse(start),
         {finish, ""} <- Integer.parse(finish) do
      {DateTime.from_unix!(start), DateTime.from_unix!(finish)}
    else
      _ -> nil
    end
  end

  def decode(_source_id), do: nil

  @doc "The lots of one subscription, each with its decoded period."
  def lots(%AiBalance{account_id: account_id, mode: mode}, provider, subscription) do
    prefix = like_prefix("#{provider}:#{subscription}:")

    from(l in AiCreditLot,
      where:
        l.account_id == ^account_id and l.mode == ^mode and l.source_type == @source and
          like(l.source_id, ^prefix)
    )
    |> Repo.all()
    |> Enum.flat_map(fn lot ->
      case decode(lot.source_id) do
        {start, finish} -> [%{lot: lot, start: start, finish: finish}]
        nil -> []
      end
    end)
  end

  @doc """
  Ends, at `start` or now if that is later than now, the lots of the subscription's periods that
  started before `start`. Lots of `start`'s own period and of later ones are left alone.
  """
  def end_earlier(%AiBalance{} = balance, provider, subscription, %DateTime{} = start) do
    at = Enum.min([start, DateTime.utc_now()], DateTime)

    ids =
      for %{lot: lot, start: s} <- lots(balance, provider, subscription),
          lot.remaining_micros > 0,
          DateTime.compare(s, start) == :lt,
          do: lot.source_id

    if ids != [], do: Ledger.end_lots(balance, @source, ids, at)
    length(ids)
  end

  @doc """
  When credits of the period starting at `start` must end: their own end, or, when a later period
  is already known, now at the latest, since a period that has been followed can no longer be spent.
  """
  def end_of(
        %AiBalance{} = balance,
        provider,
        subscription,
        %DateTime{} = start,
        %DateTime{} = finish
      ) do
    later =
      for %{start: s} <- lots(balance, provider, subscription),
          DateTime.compare(s, start) == :gt,
          do: s

    case later do
      [] -> finish
      later -> Enum.min([finish, DateTime.utc_now() | later], DateTime)
    end
  end

  @doc """
  What a period is owed after its plan changes. `segments` are `{from, credits_micros}` sorted by
  `from`, the first being the period's own start and plan. Each prefix assumes the plan it ends on
  runs to the period's end; the period is owed the most any prefix gives, never less than the plan
  it started with.
  """
  def owed(segments, %DateTime{} = start, %DateTime{} = finish) do
    total = max(1, DateTime.diff(finish, start))

    segments
    |> Enum.with_index()
    |> Enum.map(fn {{from, credits}, k} ->
      before =
        segments
        |> Enum.take(k)
        |> Enum.zip(Enum.drop(segments, 1) |> Enum.take(k))
        |> Enum.map(fn {{a, c}, {b, _}} -> div(c * clamp(DateTime.diff(b, a), total), total) end)
        |> Enum.sum()

      before + div(credits * clamp(DateTime.diff(finish, from), total), total)
    end)
    |> Enum.max(fn -> 0 end)
  end

  defp like_prefix(text), do: String.replace(text, ~r/[\\%_]/, "\\\\\\0") <> "%"

  defp clamp(seconds, total), do: seconds |> max(0) |> min(total)

  @doc "Credits already granted for a period: its own lot and its plan changes' lots."
  def granted(mode, base_key) do
    Repo.one(
      from(l in AiCreditLot,
        where:
          l.mode == ^mode and l.source_type == @source and
            (l.source_id == ^base_key or like(l.source_id, ^like_prefix(base_key <> ":change:"))),
        select: coalesce(sum(l.granted_micros), 0)
      )
    )
    |> case do
      %Decimal{} = d -> Decimal.to_integer(d)
      n -> n
    end
  end
end
