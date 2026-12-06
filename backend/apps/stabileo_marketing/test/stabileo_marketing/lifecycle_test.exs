defmodule StabileoMarketing.LifecycleTest do
  use StabileoMarketing.ConnCase, async: true

  import Ecto.Query

  alias StabileoMarketing.{Days, Lifecycle}
  alias StabileoRepo.Schemas.{AccountActiveDay, AccountMilestone}

  @definition %{min_days: 2, window: 30, require: nil}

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

    assert on.(today, %{min_days: 2, window: 30, require: nil}) == "active"
    assert on.(today, %{min_days: 3, window: 30, require: nil}) == "occasional"
    assert on.(today, %{min_days: 2, window: 7, require: nil}) == "occasional"
    assert on.(today, %{min_days: 1, window: 7, require: "first_save"}) == "active"
    assert on.(Date.add(today, -2), %{min_days: 1, window: 7, require: "first_save"}) == "occasional"
    assert on.(today, %{min_days: 1, window: 7, require: "first_export"}) == "occasional"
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

    report = Lifecycle.report(Date.range(Date.add(today, -4), today), %{min_days: 2, window: 30, require: nil})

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

  test "the definition is read from the request, with defaults, and refused when it cannot hold" do
    assert Lifecycle.definition(%{}) == {:ok, %{min_days: 2, window: 30, require: nil}}
    assert Lifecycle.definition(%{"min_days" => "3", "window" => "7", "require" => "first_save"}) == {:ok, %{min_days: 3, window: 7, require: "first_save"}}
    assert Lifecycle.definition(%{"require" => "none"}) == {:ok, %{min_days: 2, window: 30, require: nil}}
    assert {:error, {:validation, _}} = Lifecycle.definition(%{"min_days" => "8", "window" => "7"})
    assert {:error, {:validation, _}} = Lifecycle.definition(%{"window" => "400"})
    assert {:error, {:validation, _}} = Lifecycle.definition(%{"require" => "first_login"})
  end
end
