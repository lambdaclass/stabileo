defmodule StabileoMarketing.LifecycleTest do
  use StabileoMarketing.ConnCase, async: true

  import Ecto.Query

  alias StabileoMarketing.{Days, Lifecycle}
  alias StabileoRepo.Schemas.{AccountActiveDay, AccountMilestone}

  @definition %{min_days: 2, window: 30, weeks: nil, min_weeks: nil, require: nil}

  defp days_in(min_days, window, require \\ nil),
    do: %{min_days: min_days, window: window, weeks: nil, min_weeks: nil, require: require}

  defp weekly(min_days, min_weeks, weeks, require \\ nil),
    do: %{
      min_days: min_days,
      window: weeks * 7,
      weeks: weeks,
      min_weeks: min_weeks,
      require: require
    }

  defp at(days_ago), do: DateTime.utc_now() |> DateTime.add(-days_ago * 86_400) |> DateTime.truncate(:second)

  defp account(signed_up_days_ago, active_days_ago, opts \\ []) do
    account = Factory.insert(:account)
    Repo.update_all(from(a in StabileoRepo.Schemas.Account, where: a.id == ^account.id), set: [inserted_at: at(signed_up_days_ago)])

    if Keyword.get(opts, :shares, true),
      do: {:ok, _} = StabileoAuth.Consents.record(account, "usage_analytics", true)

    for ago <- active_days_ago,
        do: Repo.insert!(%AccountActiveDay{account_id: account.id, day: Date.add(Days.today(), -ago)})

    for {kind, ago} <- Keyword.get(opts, :milestones, []),
        do: Repo.insert!(%AccountMilestone{account_id: account.id, kind: kind, occurred_at: at(ago)})

    account
  end

  test "each account falls in one category, by its days of use" do
    today = Days.today()

    expected = %{
      account(3, [3]).id => "new",
      account(3, [3, 1]).id => "active",
      account(60, [60, 12, 2]).id => "active",
      account(60, [60, 12]).id => "occasional",
      account(20, [20]).id => "never_returned",
      account(90, [90, 80]).id => "dormant",
      account(90, [90]).id => "never_returned",
      account(90, []).id => "never_returned",
      account(90, [90, 2, 1], shares: false).id => "untracked"
    }

    assert Lifecycle.categories_on(today, @definition) == expected
    assert Lifecycle.categories_on(today, @definition, Enum.take(Map.keys(expected), 2)) |> map_size() == 2
  end

  test "the definition decides who is active: days, window and a milestone reached by then" do
    today = Days.today()
    account = account(60, [60, 20, 2], milestones: [{"first_save", 1}])
    on = fn day, definition -> Lifecycle.categories_on(day, definition)[account.id] end

    assert on.(today, days_in(2, 30)) == "active"
    assert on.(today, days_in(3, 30)) == "occasional"
    assert on.(today, days_in(2, 7)) == "occasional"
    assert on.(today, days_in(1, 7, "first_save")) == "active"
    assert on.(Date.add(today, -2), days_in(1, 7, "first_save")) == "occasional"
    assert on.(today, days_in(1, 7, "first_export")) == "occasional"
  end

  test "the report counts sign-ups and active accounts per day, and the last day's categories" do
    today = Days.today()
    account(5, [5, 4, 1])
    account(2, [2])
    account(40, [40], shares: false)

    report = Lifecycle.report(Date.range(Date.add(today, -5), today), @definition)

    assert Enum.map(report.daily, &{Date.diff(today, &1.date), &1.signups, &1.active}) ==
             [{5, 1, 0}, {4, 0, 1}, {3, 0, 1}, {2, 1, 1}, {1, 0, 1}, {0, 0, 1}]

    assert report.accounts == 3
    assert %{"active" => 1, "new" => 1, "untracked" => 1, "dormant" => 0} = report.categories
    assert report.definition == @definition
  end

  test "days of use from before the first window do not lower the count" do
    today = Days.today()
    account(80, [80, 45, 44, 43, 3, 2])

    report = Lifecycle.report(Date.range(Date.add(today, -4), today), days_in(2, 30))

    assert Enum.map(report.daily, & &1.active) == [0, 0, 1, 1, 1]
    assert List.last(report.daily).active == report.categories["active"]
  end

  test "an account that signs up after the range's last day is not in it" do
    today = Days.today()
    account(1, [1])

    report = Lifecycle.report(Date.range(Date.add(today, -9), Date.add(today, -3)), @definition)

    assert report.accounts == 0
    assert Enum.all?(report.daily, &(&1.signups == 0 and &1.active == 0))
  end

  test "a weekly habit: days a week, in enough of the last weeks, counted back from the day" do
    today = Days.today()
    on = fn account, day, definition -> Lifecycle.categories_on(day, definition)[account.id] end

    every_week = account(60, [60, 22, 15, 8, 1])
    assert on.(every_week, today, weekly(1, 4, 4)) == "active"
    assert on.(every_week, today, weekly(2, 1, 4)) == "occasional"
    assert on.(every_week, Date.add(today, -1), weekly(1, 4, 4)) == "active"
    assert on.(every_week, Date.add(today, -8), weekly(1, 4, 4)) == "occasional"

    one_week_missed = account(60, [60, 22, 8, 1])
    assert on.(one_week_missed, today, weekly(1, 4, 4)) == "occasional"
    assert on.(one_week_missed, today, weekly(1, 3, 4)) == "active"

    all_in_one_week = account(60, [60, 4, 3, 2, 1, 0])
    assert on.(all_in_one_week, today, weekly(1, 2, 4)) == "occasional"
    assert on.(all_in_one_week, today, days_in(4, 30)) == "active"
  end

  test "a weekly habit may also ask for an analysis, counted from the day it was run" do
    today = Days.today()
    account = account(60, [60, 22, 15, 8, 1], milestones: [{"first_analysis", 1}])
    on = fn day, require -> Lifecycle.categories_on(day, weekly(1, 4, 4, require))[account.id] end

    assert on.(today, "first_analysis") == "active"
    assert on.(Date.add(today, -1), "first_analysis") == "active"
    assert on.(today, "first_save") == "occasional"

    report =
      Lifecycle.report(Date.range(Date.add(today, -2), today), weekly(1, 4, 4, "first_analysis"))

    assert Enum.map(report.daily, & &1.active) == [0, 1, 1]
  end

  test "the chart, the categories and a count day by day agree, whatever the definition" do
    today = Days.today()

    patterns = [
      [100, 93, 86, 79, 72, 65, 58, 51, 44, 37, 30, 23, 16, 9, 2],
      [90, 89, 88, 60, 59, 58, 57, 30, 29, 3, 2, 1, 0],
      [80, 66, 52, 38, 24, 10],
      [70, 69, 40, 39, 38, 37, 36, 35, 34, 33, 12, 5],
      [50],
      []
    ]

    ids = for days <- patterns, into: %{}, do: {account(110, days).id, days}

    definitions =
      [days_in(1, 1), days_in(2, 7), days_in(3, 30), days_in(5, 90)] ++
        [weekly(1, 2, 2), weekly(1, 3, 4), weekly(2, 2, 6), weekly(3, 1, 3), weekly(1, 8, 12)]

    for definition <- definitions do
      report = Lifecycle.report(Date.range(Date.add(today, -75), today), definition)

      for %{date: day, active: active} <- report.daily do
        ago = Date.diff(today, day)
        expected = for {id, days} <- ids, meets?(days, ago, definition), do: id
        assert active == length(expected), "#{inspect(definition)} #{ago} days ago"
      end

      for ago <- [0, 13, 41] do
        on_day = Lifecycle.categories_on(Date.add(today, -ago), definition)

        assert on_day
               |> Enum.filter(&(elem(&1, 1) == "active"))
               |> Enum.map(&elem(&1, 0))
               |> Enum.sort() ==
                 for({id, days} <- ids, meets?(days, ago, definition), do: id) |> Enum.sort()
      end
    end
  end

  defp meets?(days, ago, %{weeks: nil} = d),
    do: Enum.count(days, &(&1 in ago..(ago + d.window - 1))) >= d.min_days

  defp meets?(days, ago, d) do
    Enum.count(0..(d.weeks - 1), fn week ->
      from = ago + week * 7
      Enum.count(days, &(&1 in from..(from + 6))) >= d.min_days
    end) >= d.min_weeks
  end
end
