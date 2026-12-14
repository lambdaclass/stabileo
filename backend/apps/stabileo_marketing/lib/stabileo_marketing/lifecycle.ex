defmodule StabileoMarketing.Lifecycle do
  @moduledoc """
  Where each account stands on a day, from the days it used the app (`account_active_days`):

    * `active`: it used the app on at least `min_days` of the last `window` days and, when the
      definition asks for a milestone, had reached it by that day;
    * `new`: it signed up less than 7 days before and is not active yet;
    * `never_returned`: it was never seen after the day it signed up;
    * `occasional`: it came back and used the app in the window, short of the definition;
    * `dormant`: it came back after the day it signed up, but not in the window;
    * `untracked`: it does not share usage data, so its days are not kept.

  The definition of active is the caller's: the admin site sends it with each request.
  """

  import Ecto.Query

  alias StabileoAuth.Consents
  alias StabileoMarketing.Days
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, AccountActiveDay, AccountMilestone}

  @categories ~w(new active occasional dormant never_returned untracked)
  @new_days 7
  @max_min_days 31
  @max_window 90
  @default %{min_days: 2, window: 30, require: nil}

  def categories, do: @categories
  def default, do: @default

  @doc "The definition in `min_days`, `window` and `require`; what is absent takes the default."
  def definition(params) do
    with {:ok, min_days} <- whole(params["min_days"], @default.min_days, @max_min_days),
         {:ok, window} <- whole(params["window"], @default.window, @max_window),
         {:ok, require} <- milestone(params["require"]),
         true <- min_days <= window do
      {:ok, %{min_days: min_days, window: window, require: require}}
    else
      _ -> {:error, {:validation, %{definition: ["min_days 1 to 31, window 1 to 90 and no shorter, require a milestone or nothing"]}}}
    end
  end

  defp whole(value, default, _max) when value in [nil, ""], do: {:ok, default}

  defp whole(value, _default, max) when is_binary(value) or is_integer(value) do
    case Integer.parse(to_string(value)) do
      {n, ""} when n >= 1 and n <= max -> {:ok, n}
      _ -> :error
    end
  end

  defp whole(_value, _default, _max), do: :error

  defp milestone(value) when value in [nil, "", "none"], do: {:ok, nil}
  defp milestone(value), do: if(value in AccountMilestone.kinds(), do: {:ok, value}, else: :error)

  @doc """
  Per day of `range`, the accounts that signed up and the ones that were active on it; and how
  the accounts that existed on its last day divide into categories. `members` is a query of
  account ids, or nil for every account.
  """
  def report(%Date.Range{} = range, definition, members \\ nil) do
    histories = histories(members, range.last)
    signups = histories |> Enum.map(& &1.signup) |> Enum.frequencies()
    active = Enum.reduce(histories, %{}, &count_active_days(&1, range, definition, &2))

    %{
      definition: definition,
      period: %{from: range.first, to: range.last},
      accounts: length(histories),
      daily:
        Enum.map(range, fn day ->
          %{date: day, signups: Map.get(signups, day, 0), active: Map.get(active, day, 0)}
        end),
      categories:
        Map.merge(
          Map.new(@categories, &{&1, 0}),
          Enum.frequencies_by(histories, &category(&1, definition, range.last))
        )
    }
  end

  @doc "`%{account_id => category}` on `day`, for `ids` or, with nil, for every account."
  def categories_on(day, definition, ids \\ nil) do
    members = if ids, do: from(a in Account, where: a.id in ^ids, select: a.id)
    members |> histories(day) |> Map.new(&{&1.id, category(&1, definition, day)})
  end

  @doc false
  def category(%{tracked: false}, _definition, _day), do: "untracked"

  def category(history, definition, day) do
    in_window = Enum.count(history.days, &(Date.diff(day, &1) in 0..(definition.window - 1)))

    cond do
      in_window >= definition.min_days and reached?(history, definition.require, day) -> "active"
      Date.diff(day, history.signup) < @new_days -> "new"
      not Enum.any?(history.days, &(Date.compare(&1, history.signup) == :gt)) -> "never_returned"
      in_window > 0 -> "occasional"
      true -> "dormant"
    end
  end

  defp reached?(_history, nil, _day), do: true

  defp reached?(history, kind, day) do
    case history.milestones[kind] do
      nil -> false
      reached -> Date.compare(reached, day) != :gt
    end
  end

  # One pass over the days from `window` before the range: `count` is the active days inside
  # the window that ends on the day being visited. A day leaves the count only if the pass
  # added it, so nothing is taken off while the first window fills.
  defp count_active_days(%{tracked: false}, _range, _definition, acc), do: acc
  defp count_active_days(%{days: []}, _range, _definition, acc), do: acc

  defp count_active_days(history, range, definition, acc) do
    days = MapSet.new(history.days)
    start = Date.add(range.first, -(definition.window - 1))

    {_count, acc} =
      Enum.reduce(Date.range(start, range.last), {0, acc}, fn day, {count, acc} ->
        leaving = Date.add(day, -definition.window)
        left = if Date.compare(leaving, start) == :lt, do: 0, else: hit(days, leaving)
        count = count + hit(days, day) - left

        if Date.compare(day, range.first) != :lt and count >= definition.min_days and
             reached?(history, definition.require, day),
           do: {count, Map.update(acc, day, 1, &(&1 + 1))},
           else: {count, acc}
      end)

    acc
  end

  defp hit(days, day), do: if(MapSet.member?(days, day), do: 1, else: 0)

  defp histories(members, last) do
    {_from, before} = Days.utc_bounds(Date.range(last, last))
    scoped = if members, do: from(a in Account, where: a.id in subquery(members)), else: Account

    accounts =
      Repo.all(from(a in scoped, where: a.inserted_at < ^before, select: {a.id, a.inserted_at}))

    ids = Enum.map(accounts, &elem(&1, 0))
    consents = Consents.current_for(ids)

    days =
      from(d in AccountActiveDay, where: d.day <= ^last, select: {d.account_id, d.day})
      |> of_members(members)
      |> Repo.all()
      |> Enum.group_by(&elem(&1, 0), &elem(&1, 1))

    milestones =
      from(m in AccountMilestone, select: {m.account_id, m.kind, m.occurred_at})
      |> of_members(members)
      |> Repo.all()
      |> Enum.group_by(&elem(&1, 0), &{elem(&1, 1), Days.local_date(elem(&1, 2))})

    Enum.map(accounts, fn {id, inserted_at} ->
      %{
        id: id,
        signup: Days.local_date(inserted_at),
        tracked: Map.fetch!(consents, id).usage_analytics == true,
        days: Map.get(days, id, []),
        milestones: Map.new(Map.get(milestones, id, []))
      }
    end)
  end

  defp of_members(query, nil), do: query
  defp of_members(query, members), do: where(query, [r], r.account_id in subquery(members))
end
