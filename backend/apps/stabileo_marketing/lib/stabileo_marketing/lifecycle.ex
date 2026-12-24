defmodule StabileoMarketing.Lifecycle do
  @moduledoc """
  Where each account stands on a day, from the days it used the app (`account_active_days`):

    * `active`: it meets the definition (`StabileoMarketing.ActiveDefinition`);
    * `new`: it signed up less than 7 days before and is not active yet;
    * `never_returned`: it was never seen after the day it signed up;
    * `occasional`: it came back and used the app in the window, short of the definition;
    * `dormant`: it came back after the day it signed up, but not in the window;
    * `untracked`: it does not share usage data, so its days are not kept.
  """

  import Ecto.Query

  alias StabileoAuth.Consents
  alias StabileoMarketing.Days
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, AccountActiveDay, AccountMilestone}

  @categories ~w(new active occasional dormant never_returned untracked)
  @new_days 7

  def categories, do: @categories

  @doc """
  Per day of `range`, the accounts that signed up and the ones that were active on it; and how
  the accounts that existed on its last day divide into categories. `members` is a query of
  account ids, or nil for every account.
  """
  def report(%Date.Range{} = range, definition, members \\ nil) do
    histories = histories(members, range.last)
    signups = histories |> Enum.map(& &1.signup) |> Enum.frequencies()
    active = histories |> Enum.flat_map(&active_runs(&1, definition)) |> per_day(range)

    %{
      definition: definition,
      period: %{from: range.first, to: range.last},
      accounts: length(histories),
      daily:
        Enum.map(range, fn day ->
          %{date: day, signups: Map.get(signups, day, 0), active: Map.fetch!(active, day)}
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
    number = Date.to_gregorian_days(day)

    cond do
      Enum.any?(active_runs(history, definition), fn {first, last} -> number in first..last//1 end) ->
        "active"

      Date.diff(day, history.signup) < @new_days ->
        "new"

      not Enum.any?(history.days, &(Date.compare(&1, history.signup) == :gt)) ->
        "never_returned"

      Enum.any?(history.days, &(Date.diff(day, &1) in 0..(definition.window - 1))) ->
        "occasional"

      true ->
        "dormant"
    end
  end

  @doc """
  The first day, from `from` up to `today`, on which `history` met `definition` counting only its
  days of use from `from` on; nil when it has not. `history` takes `days` and `milestones`
  (kind to local date), as `report/3` builds them.
  """
  def first_active_from(history, definition, from, today) do
    kept = %{history | days: Enum.filter(history.days, &(Date.compare(&1, from) != :lt))}
    last = Date.to_gregorian_days(today)

    kept
    |> active_runs(definition)
    |> Enum.map(&elem(&1, 0))
    |> Enum.filter(&(&1 <= last))
    |> Enum.min(fn -> nil end)
    |> then(&(&1 && Date.from_gregorian_days(&1)))
  end

  @doc """
  The fewest days of use after `from` needed to meet `definition`, counted as days from `from`:
  `min_days` in a period, or `min_days` in the last of `min_weeks` weeks.
  """
  def earliest_span(%{weeks: nil, min_days: min_days}), do: min_days
  def earliest_span(%{min_weeks: min_weeks, min_days: min_days}), do: (min_weeks - 1) * 7 + min_days

  # The stretches of days on which the account was active, as {first, last} in gregorian days.
  defp active_runs(%{tracked: false}, _definition), do: []

  defp active_runs(history, %{weeks: nil} = definition) do
    history
    |> day_numbers()
    |> runs(definition.min_days, definition.window)
    |> since(history, definition.require)
  end

  defp active_runs(history, definition) do
    weeks_met = history |> day_numbers() |> runs(definition.min_days, 7)

    edges =
      for {first, last} <- weeks_met,
          back <- 0..(definition.weeks - 1),
          edge <- [{first + back * 7, 1}, {last + back * 7 + 1, -1}],
          do: edge

    edges |> at_least(definition.min_weeks) |> since(history, definition.require)
  end

  defp day_numbers(history),
    do: history.days |> Enum.map(&Date.to_gregorian_days/1) |> Enum.sort()

  # The days whose last `length` days hold at least `n` of `days`: from the n-th of them until the
  # first one leaves. Overlapping stretches are joined, so a day is in one at most.
  defp runs(days, n, length) do
    days
    |> Enum.zip(Enum.drop(days, n - 1))
    |> Enum.filter(fn {first, nth} -> nth < first + length end)
    |> Enum.map(fn {first, nth} -> {nth, first + length - 1} end)
    |> Enum.reduce([], fn
      {first, last}, [{start, stop} | rest] when first <= stop ->
        [{start, max(stop, last)} | rest]

      run, rest ->
        [run | rest]
    end)
  end

  # `edges` raise or lower a level on a day; the stretches where it is `n` or more.
  defp at_least(edges, n) do
    {_level, _since, runs} =
      edges
      |> Enum.group_by(&elem(&1, 0), &elem(&1, 1))
      |> Enum.sort()
      |> Enum.reduce({0, nil, []}, fn {day, changes}, {level, since, runs} ->
        level = level + Enum.sum(changes)

        cond do
          is_nil(since) and level >= n -> {level, day, runs}
          since && level < n -> {level, nil, [{since, day - 1} | runs]}
          true -> {level, since, runs}
        end
      end)

    runs
  end

  defp since(runs, _history, nil), do: runs

  defp since(runs, history, kind) do
    case history.milestones[kind] do
      nil ->
        []

      reached ->
        reached = Date.to_gregorian_days(reached)
        for {first, last} <- runs, last >= reached, do: {max(first, reached), last}
    end
  end

  defp per_day(runs, range) do
    {from, to} = {Date.to_gregorian_days(range.first), Date.to_gregorian_days(range.last)}

    changes =
      for {first, last} <- runs,
          first <= to and last >= from,
          {day, by} <- [{max(first, from), 1}, {last + 1, -1}],
          reduce: %{},
          do: (acc -> Map.update(acc, day, by, &(&1 + by)))

    range
    |> Enum.map_reduce(0, fn day, count ->
      count = count + Map.get(changes, Date.to_gregorian_days(day), 0)
      {{day, count}, count}
    end)
    |> elem(0)
    |> Map.new()
  end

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
