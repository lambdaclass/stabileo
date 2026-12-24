defmodule StabileoMarketing.AdAccountsTest do
  use StabileoMarketing.ConnCase, async: true

  alias StabileoMarketing.{AdAccounts, Days}
  alias StabileoRepo.Schemas.{Account, AccountActiveDay, AccountMilestone, SignupSource}

  @definition %{min_days: 2, window: 7, weeks: nil, min_weeks: nil, require: nil}

  defp account(days_ago, attrs \\ %{}, tracked \\ true) do
    account = Factory.insert(:account)
    signed = Days.today() |> Date.add(-days_ago) |> noon()
    Repo.update_all(from(a in Account, where: a.id == ^account.id), set: [inserted_at: signed])

    Repo.insert!(
      struct(
        SignupSource,
        Map.merge(
          %{account_id: account.id, channel: "meta", paid: true, utm_campaign: "Arranque"},
          attrs
        )
      )
    )

    if tracked, do: {:ok, _} = StabileoAuth.Consents.record(account, "usage_analytics", true)
    %{account | inserted_at: signed}
  end

  defp noon(date), do: DateTime.new!(date, ~T[15:00:00], "Etc/UTC")

  defp reach(account, kind, hours) do
    Repo.insert!(%AccountMilestone{
      account_id: account.id,
      kind: kind,
      occurred_at: DateTime.add(account.inserted_at, hours * 3600)
    })
  end

  defp used(account, day_after) do
    Repo.insert!(%AccountActiveDay{
      account_id: account.id,
      day: account.inserted_at |> Days.local_date() |> Date.add(day_after)
    })
  end

  defp report(days \\ 40) do
    today = Days.today()
    AdAccounts.report(Date.range(Date.add(today, -days), today), today, @definition)
  end

  defp row(report, account), do: Enum.find(report.accounts, &(&1.id == account.id))

  test "each account says whether it solved a model, finished a tutorial, or neither" do
    solver = account(20)
    reach(solver, "first_tutorial", 1)
    reach(solver, "first_analysis", 2)
    reach(solver, "activation", 1)
    reach(solver, "first_save", 3)
    toured = account(20)
    reach(toured, "first_tutorial", 5)
    idle = account(20)
    silent = account(20, %{}, false)

    report = report()

    assert %{
             outcome: "solved",
             activated: true,
             hours_to_first_result: 1.0,
             campaign: "Arranque",
             channel: "meta"
           } =
             row(report, solver)

    assert row(report, solver).saved_at

    assert %{outcome: "tutorial", activated: false, hours_to_first_result: 5.0} =
             row(report, toured)

    assert %{outcome: "none", tracked: true, hours_to_first_result: nil} = row(report, idle)
    assert %{outcome: "untracked", tracked: false} = row(report, silent)
    assert row(report, idle).email == idle.email

    assert %{
             accounts: 4,
             tracked: 3,
             outcomes: %{"solved" => 1, "tutorial" => 1, "none" => 1, "untracked" => 1},
             saved: 1,
             activated: 1,
             median_hours_to_first_result: 3.0
           } = report.totals
  end

  test "coming back counts once day 7 has ended, staying once the definition could have been met a week before, and both leave untracked accounts out" do
    back = account(20)
    used(back, 3)
    used(back, 10)
    used(back, 12)
    once = account(20)
    used(once, 2)
    gone = account(20)
    young = account(10)
    used(young, 8)
    used(young, 9)
    account(20, %{}, false)

    report = report()

    assert report.retention == %{definition: @definition, judged_after: 15}
    assert %{returned_week1: true, retained: true, days_active: 3} = row(report, back)
    assert row(report, back).retained_on == back.inserted_at |> Days.local_date() |> Date.add(12)
    assert %{returned_week1: true, retained: false, retained_on: nil} = row(report, once)
    assert %{returned_week1: false, retained: false, last_active_on: nil} = row(report, gone)
    assert %{retained: true, retained_eligible: false, week1_eligible: true} = row(report, young)

    assert row(report, back).last_active_on ==
             back.inserted_at |> Days.local_date() |> Date.add(12)

    assert report.totals.returned_week1 == %{count: 2, of: 4}
    assert report.totals.retained == %{count: 1, of: 3}
  end

  test "staying is the admin's definition of an active account, met from day 8 on with the days from day 8 only" do
    arrival_only = account(30)
    used(arrival_only, 6)
    used(arrival_only, 8)
    spread = account(30)
    used(spread, 9)
    used(spread, 20)
    steady = account(30)
    used(steady, 15)
    used(steady, 18)

    report = report()

    refute row(report, arrival_only).retained
    refute row(report, spread).retained
    assert row(report, steady).retained
    assert row(report, steady).retained_on == steady.inserted_at |> Days.local_date() |> Date.add(18)

    loose = %{@definition | min_days: 1}
    today = Days.today()
    looser = AdAccounts.report(Date.range(Date.add(today, -40), today), today, loose)
    assert Enum.all?([arrival_only, spread, steady], &row(looser, &1).retained)
    assert looser.retention.judged_after == 14
  end

  test "a weekly habit or a required milestone in the definition holds for staying too" do
    weekly = %{min_days: 1, window: 14, weeks: 2, min_weeks: 2, require: nil}
    early = account(14)
    used(early, 8)
    used(early, 14)
    later = account(20)
    used(later, 8)
    used(later, 14)
    today = Days.today()
    report = AdAccounts.report(Date.range(Date.add(today, -40), today), today, weekly)

    refute row(report, early).retained
    assert row(report, later).retained
    assert row(report, later).retained_on == later.inserted_at |> Days.local_date() |> Date.add(15)
    assert report.retention.judged_after == 21

    needs_save = %{@definition | require: "first_save"}
    saver = account(30)
    used(saver, 10)
    used(saver, 12)
    reach(saver, "first_save", 11 * 24)
    no_saver = account(30)
    used(no_saver, 10)
    used(no_saver, 12)
    report = AdAccounts.report(Date.range(Date.add(today, -40), today), today, needs_save)

    assert row(report, saver).retained
    refute row(report, no_saver).retained
  end

  test "the funnel counts each step inside the one before, whatever the account's age" do
    solver = account(30)
    reach(solver, "first_analysis", 1)
    used(solver, 3)
    used(solver, 10)
    used(solver, 12)
    toured = account(4)
    reach(toured, "first_tutorial", 1)
    used(toured, 2)
    quiet_solver = account(30)
    reach(quiet_solver, "first_analysis", 1)
    used(quiet_solver, 10)
    used(quiet_solver, 12)
    idle = account(30)
    used(idle, 3)
    used(idle, 10)
    used(idle, 12)

    assert report().totals.so_far == %{first_result: 3, returned_week1: 2, retained: 1}
  end

  test "staying is split by what the account did first, so activation can be checked against retention" do
    solver = account(30)
    reach(solver, "first_analysis", 1)
    used(solver, 12)
    used(solver, 14)
    other_solver = account(30)
    reach(other_solver, "first_analysis", 1)
    idle = account(30)
    used(idle, 1)

    assert %{
             "solved" => %{count: 1, of: 2},
             "tutorial" => %{count: 0, of: 0},
             "none" => %{count: 0, of: 1}
           } = report().totals.retained_by_outcome
  end

  test "weekly cohorts count each week only for accounts old enough for it" do
    old = account(30)
    reach(old, "first_analysis", 1)
    used(old, 2)
    used(old, 16)
    recent = account(9)
    used(recent, 4)

    cohorts = report().cohorts
    old_week = old.inserted_at |> Days.local_date() |> Date.beginning_of_week()
    recent_week = recent.inserted_at |> Days.local_date() |> Date.beginning_of_week()

    assert %{accounts: 1, first_result: 1, solved: 1, weeks: [w1, w2, w3, w4]} =
             Enum.find(cohorts, &(&1.week == old_week))

    assert {w1, w2, w3, w4} ==
             {%{count: 1, of: 1}, %{count: 0, of: 1}, %{count: 1, of: 1}, %{count: 0, of: 1}}

    assert %{weeks: [%{count: 1, of: 1}, %{count: 0, of: 0} | _]} =
             Enum.find(cohorts, &(&1.week == recent_week))

    assert hd(cohorts).week == Enum.max([old_week, recent_week], Date)
  end

  test "organic accounts are summed apart and not listed" do
    organic = account(5, %{channel: "direct", paid: false, utm_campaign: nil})
    reach(organic, "first_analysis", 1)
    account(5)

    report = report()
    assert report.organic.accounts == 1
    assert report.organic.outcomes["solved"] == 1
    assert report.totals.accounts == 1
    assert row(report, organic) == nil
  end

  test "today's standing comes from the active definition" do
    regular = account(20)
    used(regular, 19)
    used(regular, 20)

    assert row(report(), regular).category == "active"
  end

  test "an empty period answers zeros" do
    today = Days.today()

    report =
      AdAccounts.report(
        Date.range(Date.add(today, -400), Date.add(today, -399)),
        today,
        @definition
      )

    assert report.accounts == []
    assert report.cohorts == []
    assert report.truncated == false

    assert %{
             accounts: 0,
             tracked: 0,
             retained: %{count: 0, of: 0},
             so_far: %{first_result: 0, returned_week1: 0, retained: 0},
             median_hours_to_first_result: nil
           } = report.totals
  end
end
