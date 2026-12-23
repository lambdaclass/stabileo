defmodule StabileoMarketing.Acquisition do
  @moduledoc """
  Campaign, ad set and ad are the ads' `utm_campaign`, `utm_term` and `utm_content`, as the
  URL parameters in Settings → Advertising set them. Coming back counts only accounts whose
  first 7 days have all ended. `impressions` and `clicks` are the ads' own, from the platform,
  nil where no spend line carries them; `ads` in the totals counts only the accounts an ad
  brought, against everything spent.
  """

  import Ecto.Query

  alias StabileoMarketing.{Days, Spend}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, AccountActiveDay, AccountMilestone, SignupSource}

  @top_campaigns 20

  def report(%Date.Range{} = range, today) do
    {from, to} = Days.utc_bounds(range)

    accounts =
      Repo.all(
        from(a in Account,
          left_join: s in SignupSource,
          on: s.account_id == a.id,
          where: a.inserted_at >= ^from and a.inserted_at < ^to,
          select: %{
            id: a.id,
            at: a.inserted_at,
            channel: coalesce(s.channel, "unknown"),
            paid: s.paid,
            trigger: s.trigger,
            campaign: s.utm_campaign,
            ad_set: s.utm_term,
            ad: s.utm_content
          }
        )
      )

    ids = Enum.map(accounts, & &1.id)

    milestones =
      from(m in AccountMilestone, where: m.account_id in ^ids, select: {m.account_id, m.kind, m.occurred_at})
      |> Repo.all()
      |> Enum.group_by(&elem(&1, 0), &{elem(&1, 1), elem(&1, 2)})
      |> Map.new(fn {id, kinds} -> {id, Map.new(kinds)} end)

    days =
      from(d in AccountActiveDay, where: d.account_id in ^ids, select: {d.account_id, d.day})
      |> Repo.all()
      |> Enum.group_by(&elem(&1, 0), &elem(&1, 1))

    rows =
      Enum.map(accounts, fn account ->
        reached = Map.get(milestones, account.id, %{})
        signup_day = Days.local_date(account.at)

        Map.merge(account, %{
          analyzed: Map.has_key?(reached, "first_analysis"),
          saved: Map.has_key?(reached, "first_save"),
          exported: Map.has_key?(reached, "first_export"),
          tutorial: Map.has_key?(reached, "first_tutorial"),
          activated: Map.has_key?(reached, "activation"),
          hours_to_save: hours(account.at, reached["first_save"]),
          hours_to_activation: hours(account.at, reached["activation"]),
          eligible: Date.diff(today, signup_day) > 7,
          returned:
            Enum.any?(Map.get(days, account.id, []), fn day ->
              Date.diff(day, signup_day) in 1..7
            end)
        })
      end)

    spend =
      Enum.map(Spend.in_window(range), fn line ->
        Map.merge(line, %{ck: key(line.campaign), sk: key(line.ad_set), ak: key(line.ad)})
      end)

    %{
      period: %{from: range.first, to: range.last},
      totals:
        rows
        |> summary()
        |> Map.merge(cost(spend))
        |> Map.put(:ads, rows |> Enum.filter(&(&1.paid == true)) |> summary() |> Map.merge(cost(spend))),
      channels: channels(rows, spend),
      triggers: group(rows, &(&1.trigger || "unknown"), :trigger),
      campaigns:
        rows
        |> Enum.filter(&(&1.campaign != nil))
        |> campaigns(spend)
        |> Enum.sort_by(&{-&1.accounts, -spent(&1.spend), &1.campaign})
        |> Enum.take(@top_campaigns),
      daily: daily(range, rows)
    }
  end

  defp key(nil), do: ""
  defp key(text), do: text |> String.trim() |> String.downcase()

  defp channels(rows, spend) do
    names = Enum.uniq(Enum.map(rows, & &1.channel) ++ Enum.map(spend, & &1.channel))

    names
    |> Enum.map(fn channel ->
      own = Enum.filter(rows, &(&1.channel == channel))
      own |> summary() |> Map.merge(cost(Enum.filter(spend, &(&1.channel == channel)))) |> Map.put(:channel, channel)
    end)
    |> Enum.sort_by(&{-&1.accounts, -spent(&1.spend)})
  end

  defp campaigns(rows, spend) do
    keys = Enum.uniq(Enum.map(rows, &{&1.channel, key(&1.campaign)}) ++ Enum.map(spend, &{&1.channel, &1.ck}))

    Enum.map(keys, fn {channel, ck} ->
      own = Enum.filter(rows, &(&1.channel == channel and key(&1.campaign) == ck))
      lines = Enum.filter(spend, &(&1.channel == channel and &1.ck == ck))
      name = (List.first(own) && List.first(own).campaign) || List.first(lines).campaign

      own
      |> summary()
      |> Map.merge(cost(lines))
      |> Map.merge(%{
        channel: channel,
        campaign: name,
        ad_sets: levels(own, lines, :ad_set, :sk, :ad_set, fn set_rows, set_lines ->
          levels(set_rows, set_lines, :ad, :ak, :ad, fn _ad_rows, _ad_lines -> nil end)
        end)
      })
    end)
  end

  defp levels(rows, lines, field, line_key, name_key, children) do
    spent_here = Enum.reject(lines, &(Map.fetch!(&1, line_key) == ""))
    keys = Enum.uniq(Enum.map(rows, &key(Map.fetch!(&1, field))) ++ Enum.map(spent_here, &Map.fetch!(&1, line_key)))

    keys
    |> Enum.map(fn k ->
      own = Enum.filter(rows, &(key(Map.fetch!(&1, field)) == k))
      mine = Enum.filter(spent_here, &(Map.fetch!(&1, line_key) == k))

      name =
        case {own, mine} do
          {[row | _], _} -> Map.fetch!(row, field)
          {[], [line | _]} -> Map.fetch!(line, field)
        end

      base = own |> summary() |> Map.merge(cost(mine)) |> Map.put(name_key, name)

      case children.(own, mine) do
        nil -> base
        nested -> Map.put(base, :ads, nested)
      end
    end)
    |> Enum.sort_by(&{-&1.accounts, -spent(&1.spend)})
  end

  defp cost(lines), do: %{spend: money(lines), impressions: total(lines, :impressions), clicks: total(lines, :clicks)}

  defp total(lines, field) do
    case lines |> Enum.map(&Map.fetch!(&1, field)) |> Enum.reject(&is_nil/1) do
      [] -> nil
      counts -> Enum.sum(counts)
    end
  end

  defp money(lines) do
    lines
    |> Enum.group_by(& &1.currency, & &1.amount)
    |> Enum.map(fn {currency, amounts} ->
      %{currency: currency, amount: amounts |> Enum.reduce(Decimal.new(0), &Decimal.add/2) |> Decimal.round(2)}
    end)
    |> Enum.sort_by(&Decimal.to_float(&1.amount), :desc)
  end

  defp spent([]), do: 0.0
  defp spent([%{amount: amount} | _]), do: Decimal.to_float(amount)

  defp daily(range, rows) do
    by_date = Enum.group_by(rows, &Days.local_date(&1.at))

    Enum.map(range, fn date ->
      day_rows = Map.get(by_date, date, [])
      %{date: date, accounts: length(day_rows), by_channel: Enum.frequencies_by(day_rows, & &1.channel)}
    end)
  end

  defp group(rows, key, name) do
    rows
    |> Enum.group_by(key)
    |> Enum.map(fn {value, group} -> Map.put(summary(group), name, value) end)
    |> Enum.sort_by(&(-&1.accounts))
  end

  defp summary(rows) do
    eligible = Enum.filter(rows, & &1.eligible)
    hours = fn field -> rows |> Enum.map(&Map.fetch!(&1, field)) |> Enum.reject(&is_nil/1) |> Enum.sort() end

    %{
      accounts: length(rows),
      paid: Enum.count(rows, &(&1.paid == true)),
      analyzed: Enum.count(rows, & &1.analyzed),
      saved: Enum.count(rows, & &1.saved),
      exported: Enum.count(rows, & &1.exported),
      tutorial: Enum.count(rows, & &1.tutorial),
      activated: Enum.count(rows, & &1.activated),
      return_eligible: length(eligible),
      returned: Enum.count(eligible, & &1.returned),
      median_hours_to_save: median(hours.(:hours_to_save)),
      median_hours_to_activation: median(hours.(:hours_to_activation))
    }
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
