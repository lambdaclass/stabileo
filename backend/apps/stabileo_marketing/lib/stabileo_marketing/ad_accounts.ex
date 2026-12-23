defmodule StabileoMarketing.AdAccounts do
  @moduledoc """
  The accounts an ad brought (`signup_sources.paid`), one by one, and what each did after
  signing up: whether it solved a model (`first_analysis`), finished a tutorial
  (`first_tutorial`), saved, came back in its first week and kept using the app after it.

  `outcome` is the furthest the account got: `solved`, `tutorial`, `none`, or `untracked` when
  it shares no usage data and reached nothing, since nothing it did was kept. Rates leave the
  untracked accounts out, so a campaign whose sign-ups refused usage data does not look worse.

  `retained` is the admin's definition of an active account (`StabileoMarketing.ActiveDefinition`)
  met on day 8 or later, counting only the days of use from day 8 on, so the week of arrival alone
  never meets it; `retained_on` is the first day it did.

  Coming back in the first week counts accounts whose day 7 has ended; `retained` counts accounts
  whose day `judged_after` has ended (`retention`): a week past the first day on which the
  definition could be met; week `n` of a cohort counts accounts whose day `7n` has ended.

  `so_far` is the funnel, each step inside the one before and counted whatever the account's
  age: a first result, then back in week 1, then retained. `so_far` counts every account that already did either,
  whatever its age, so it matches the list; the rates stay on the accounts old enough.
  """

  import Ecto.Query

  alias StabileoAuth.Consents
  alias StabileoMarketing.{ActiveDefinition, Days, Lifecycle}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, AccountActiveDay, AccountMilestone, SignupSource}

  @limit 1000
  @outcomes ~w(solved tutorial none untracked)

  def outcomes, do: @outcomes

  def report(%Date.Range{} = range, today, definition \\ ActiveDefinition.current()) do
    {from, to} = Days.utc_bounds(range)

    accounts =
      Repo.all(
        from(a in Account,
          join: s in SignupSource,
          on: s.account_id == a.id,
          where: a.inserted_at >= ^from and a.inserted_at < ^to,
          order_by: [desc: a.inserted_at, desc: a.id],
          select: %{
            id: a.id,
            name: a.name,
            email: a.email,
            at: a.inserted_at,
            paid: s.paid,
            channel: s.channel,
            campaign: s.utm_campaign,
            ad_set: s.utm_term,
            ad: s.utm_content
          }
        )
      )

    ids = Enum.map(accounts, & &1.id)
    consents = Consents.current_for(ids)
    milestones = milestones(ids)
    days = days(ids)
    categories = if ids == [], do: %{}, else: Lifecycle.categories_on(today, definition, ids)
    judged_after = judged_after(definition)

    rows =
      Enum.map(accounts, fn account ->
        row(account, %{
          today: today,
          tracked: consents |> Map.fetch!(account.id) |> Map.fetch!(:usage_analytics) == true,
          reached: Map.get(milestones, account.id, %{}),
          days: Map.get(days, account.id, []),
          category: Map.get(categories, account.id),
          definition: definition,
          judged_after: judged_after
        })
      end)

    {paid, organic} = Enum.split_with(rows, &(&1.paid == true))

    %{
      period: %{from: range.first, to: range.last},
      retention: %{definition: definition, judged_after: judged_after},
      totals: summary(paid),
      organic: summary(organic),
      cohorts: cohorts(paid),
      accounts: paid |> Enum.take(@limit) |> Enum.map(&Map.drop(&1, [:paid, :at, :days_after])),
      truncated: length(paid) > @limit
    }
  end

  defp row(account, %{today: today, reached: reached} = seen) do
    signup = Days.local_date(account.at)
    age = Date.diff(today, signup)
    after_signup = seen.days |> Enum.map(&Date.diff(&1, signup)) |> Enum.filter(&(&1 > 0))
    solved = reached["first_analysis"]

    retained_on =
      Lifecycle.first_active_from(
        %{days: seen.days, milestones: Map.new(reached, fn {kind, at} -> {kind, Days.local_date(at)} end)},
        seen.definition,
        Date.add(signup, 8),
        seen.today
      )
    tutorial = reached["first_tutorial"]

    Map.merge(account, %{
      signed_up_at: account.at,
      tracked: seen.tracked,
      solved_at: solved,
      tutorial_at: tutorial,
      saved_at: reached["first_save"],
      exported_at: reached["first_export"],
      activated: Map.has_key?(reached, "activation"),
      outcome: outcome(solved, tutorial, seen.tracked),
      hours_to_first_result: hours(account.at, earliest(solved, tutorial)),
      returned_week1: Enum.any?(after_signup, &(&1 in 1..7)),
      week1_eligible: age > 7,
      retained: retained_on != nil,
      retained_on: retained_on,
      retained_eligible: age > seen.judged_after,
      days_active: length(seen.days),
      last_active_on: Enum.max(seen.days, Date, fn -> nil end),
      category: seen.category,
      cohort: Date.beginning_of_week(signup),
      days_after: after_signup,
      age: age
    })
  end

  defp first_result?(row), do: row.outcome in ["solved", "tutorial"]

  defp judged_after(definition), do: 13 + Lifecycle.earliest_span(definition)

  defp outcome(solved, _tutorial, _tracked) when not is_nil(solved), do: "solved"
  defp outcome(nil, tutorial, _tracked) when not is_nil(tutorial), do: "tutorial"
  defp outcome(nil, nil, true), do: "none"
  defp outcome(nil, nil, false), do: "untracked"

  defp earliest(nil, b), do: b
  defp earliest(a, nil), do: a
  defp earliest(a, b), do: if(DateTime.compare(a, b) == :gt, do: b, else: a)

  defp summary(rows) do
    known = Enum.reject(rows, &(&1.outcome == "untracked"))
    by_outcome = Enum.frequencies_by(rows, & &1.outcome)

    %{
      accounts: length(rows),
      tracked: length(known),
      outcomes: Map.new(@outcomes, &{&1, Map.get(by_outcome, &1, 0)}),
      saved: Enum.count(rows, & &1.saved_at),
      activated: Enum.count(rows, & &1.activated),
      active_now: Enum.count(rows, &(&1.category == "active")),
      returned_week1: share(known, & &1.week1_eligible, & &1.returned_week1),
      retained: share(known, & &1.retained_eligible, & &1.retained),
      so_far: %{
        first_result: Enum.count(known, &first_result?/1),
        returned_week1: Enum.count(known, &(first_result?(&1) and &1.returned_week1)),
        retained: Enum.count(known, &(first_result?(&1) and &1.returned_week1 and &1.retained))
      },
      retained_by_outcome:
        Map.new(~w(solved tutorial none), fn kind ->
          {kind,
           share(Enum.filter(known, &(&1.outcome == kind)), & &1.retained_eligible, & &1.retained)}
        end),
      median_hours_to_first_result:
        rows
        |> Enum.map(& &1.hours_to_first_result)
        |> Enum.reject(&is_nil/1)
        |> Enum.sort()
        |> median()
    }
  end

  defp cohorts(rows) do
    rows
    |> Enum.group_by(& &1.cohort)
    |> Enum.sort_by(&elem(&1, 0), {:desc, Date})
    |> Enum.map(fn {week, group} ->
      known = Enum.reject(group, &(&1.outcome == "untracked"))

      %{
        week: week,
        accounts: length(group),
        tracked: length(known),
        first_result: Enum.count(known, &(&1.outcome in ["solved", "tutorial"])),
        solved: Enum.count(known, &(&1.outcome == "solved")),
        weeks:
          Enum.map(1..4, fn n ->
            share(known, &(&1.age > 7 * n), fn row ->
              Enum.any?(row.days_after, &(&1 in (7 * n - 6)..(7 * n)))
            end)
          end)
      }
    end)
  end

  defp share(rows, eligible?, hit?) do
    eligible = Enum.filter(rows, eligible?)
    %{count: Enum.count(eligible, hit?), of: length(eligible)}
  end

  defp milestones([]), do: %{}

  defp milestones(ids) do
    from(m in AccountMilestone,
      where: m.account_id in ^ids,
      select: {m.account_id, m.kind, m.occurred_at}
    )
    |> Repo.all()
    |> Enum.group_by(&elem(&1, 0), &{elem(&1, 1), elem(&1, 2)})
    |> Map.new(fn {id, kinds} -> {id, Map.new(kinds)} end)
  end

  defp days([]), do: %{}

  defp days(ids) do
    from(d in AccountActiveDay, where: d.account_id in ^ids, select: {d.account_id, d.day})
    |> Repo.all()
    |> Enum.group_by(&elem(&1, 0), &elem(&1, 1))
  end

  defp hours(_signed_up, nil), do: nil
  defp hours(signed_up, at), do: max(DateTime.diff(at, signed_up, :second), 0) / 3600

  defp median([]), do: nil

  defp median(sorted) do
    middle = div(length(sorted), 2)

    if rem(length(sorted), 2) == 1,
      do: Enum.at(sorted, middle),
      else: (Enum.at(sorted, middle - 1) + Enum.at(sorted, middle)) / 2
  end
end
