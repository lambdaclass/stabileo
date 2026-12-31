defmodule StabileoAi.Monitor.OutlookTest do
  use ExUnit.Case, async: true

  alias StabileoAi.Monitor.Outlook

  @now ~U[2026-12-30 12:00:00Z]
  @usd 1_000_000
  @settings %{
    "intervention_hours" => 12,
    "reserve_micros" => 5 * @usd,
    "reserve_margin_percent" => 50
  }

  defp steady(hours, per_hour, opts \\ []) do
    for h <- hours..0//-1 do
      %{
        at: DateTime.add(@now, -h * 3600, :second),
        spent: (hours - h) * per_hour + Keyword.get(opts, :from, 0),
        fingerprint: Keyword.get(opts, :key, "a")
      }
    end
  end

  defp read(series, opts \\ []), do: Outlook.read(series, @settings, @now, opts)

  test "a steady pace gives the rate, the time left and the reserve for the time it takes to act" do
    outlook = read(steady(48, 2 * @usd), remaining: 40 * @usd)

    assert outlook.rate == 2 * @usd
    assert outlook.hours_left == 20.0
    assert outlook.runs_out_at == ~U[2026-12-31 08:00:00Z]
    assert outlook.reserve == 36 * @usd
    assert outlook.reserve_basis == :measured
  end

  test "says before or after the renewal only when OpenRouter dates it" do
    series = steady(48, 2 * @usd)

    assert read(series, remaining: 40 * @usd, resets_at: ~U[2027-01-01 00:00:00Z]).before_reset ==
             true

    assert read(series, remaining: 40 * @usd, resets_at: ~U[2026-12-31 00:00:00Z]).before_reset ==
             false

    assert read(series, remaining: 40 * @usd).before_reset == nil
  end

  test "with less than half a day of readings there is no pace and no date, but what was spent already counts for the reserve" do
    outlook = read(steady(6, 2 * @usd), remaining: 40 * @usd)

    assert outlook.rate == nil
    assert outlook.hours_left == nil
    assert outlook.runs_out_at == nil
    assert outlook.reserve_basis == :measured
    assert outlook.reserve == 18 * @usd
  end

  test "no readings at all: only the minimum reserve" do
    outlook = read([], remaining: 40 * @usd)
    assert outlook.reserve == 5 * @usd
    assert outlook.reserve_basis == :minimum
    assert outlook.hours_left == nil
    assert outlook.last_hour == 0
  end

  test "the reserve follows the worst stretch, not the average" do
    calm = steady(72, 0)

    burst =
      Enum.map(calm, fn r ->
        if DateTime.diff(@now, r.at) <= 30 * 3600, do: %{r | spent: 60 * @usd}, else: r
      end)

    outlook = read(burst, remaining: 200 * @usd)
    assert outlook.reserve == 90 * @usd
    assert outlook.rate < 3 * @usd
  end

  test "requests under way add their likely cost to the reserve" do
    without = read(steady(48, @usd), remaining: 40 * @usd)
    with_four = read(steady(48, @usd), remaining: 40 * @usd, active: 4, costliest: 3 * @usd)
    assert with_four.reserve == without.reserve + 12 * @usd
  end

  test "a change of key or a total that starts again is not spending" do
    old =
      steady(48, @usd, key: "a", from: 500 * @usd)
      |> Enum.filter(&(DateTime.diff(@now, &1.at) > 86_400))

    new = steady(24, @usd, key: "b")
    outlook = read(old ++ new, remaining: 40 * @usd)

    assert outlook.rate == @usd
    assert outlook.reserve == 18 * @usd
  end

  test "a gap in the readings spreads what was spent over it" do
    ends = steady(48, 2 * @usd) |> Enum.filter(&(DateTime.diff(@now, &1.at) in [48 * 3600, 0]))
    outlook = read(ends, remaining: 40 * @usd)
    assert outlook.rate == 2 * @usd
    assert outlook.last_hour == 2 * @usd
  end

  test "the last hour against a usual one" do
    spike =
      List.update_at(steady(48, @usd), -1, fn r -> %{r | spent: r.spent + 29 * @usd} end)

    outlook = read(spike, remaining: 400 * @usd)
    assert outlook.last_hour == 30 * @usd
    assert outlook.usual_hour == @usd
  end

  test "nothing spent: no date, whatever is left; nothing left: now" do
    assert read(steady(48, 0), remaining: 40 * @usd).hours_left == nil
    assert read(steady(48, 0), remaining: 0).hours_left == 0.0
    assert read(steady(48, @usd), remaining: -3).hours_left == 0.0
    assert read(steady(48, @usd)).hours_left == nil
  end
end
