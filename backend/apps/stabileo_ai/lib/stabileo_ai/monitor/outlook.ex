defmodule StabileoAi.Monitor.Outlook do
  @moduledoc """
  What the readings say about what comes next: how fast an environment spends, how much must stay
  available for someone to act in time, and when each limit runs out.

  A time is given only with half a day of readings behind it. Spending is never compared across a
  change of key, and a figure that goes down (a period that starts again) is not negative spending.
  """

  @hour 3600
  @enough_s 12 * @hour
  @day_s 24 * @hour
  @week_s 7 * @day_s

  defstruct [
    :reserve,
    :reserve_basis,
    :rate,
    :hours_left,
    :runs_out_at,
    :before_reset,
    :resets_at,
    :last_hour,
    :usual_hour
  ]

  @type t :: %__MODULE__{}

  @doc """
  `series` is a list of `%{at, spent, fingerprint}`, oldest first, `spent` a running total.
  Options: `remaining` (nil without a limit), `resets_at`, `active` requests, the `costliest` one.
  """
  def read(series, settings, now, opts) do
    segments = segments(series)
    hours = by_hour(segments, now)
    rate = rate(segments, now)
    remaining = opts[:remaining]
    left = hours_left(remaining, rate)
    runs_out_at = left && DateTime.add(now, round(left * @hour), :second)

    {reserve, basis} = reserve(hours, settings, opts)

    %__MODULE__{
      reserve: reserve,
      reserve_basis: basis,
      rate: rate,
      hours_left: left,
      runs_out_at: runs_out_at,
      resets_at: opts[:resets_at],
      before_reset: before_reset(runs_out_at, opts[:resets_at]),
      last_hour: spent_since(segments, now, @hour),
      usual_hour: usual_hour(segments, now)
    }
  end

  defp segments(series) do
    series
    |> Enum.zip(Enum.drop(series, 1))
    |> Enum.filter(fn {a, b} ->
      a.fingerprint == b.fingerprint and b.spent >= a.spent and
        DateTime.compare(b.at, a.at) == :gt
    end)
    |> Enum.map(fn {a, b} -> {unix(a.at), unix(b.at), b.spent - a.spent} end)
  end

  defp spent_since(segments, now, seconds) do
    from = unix(now) - seconds
    segments |> Enum.map(&share(&1, from, unix(now))) |> Enum.sum() |> round()
  end

  defp share({from, to, spent}, start, stop) do
    overlap = min(to, stop) - max(from, start)
    if overlap > 0, do: spent * overlap / (to - from), else: 0
  end

  defp covered(segments, now, seconds) do
    start = unix(now) - seconds

    segments
    |> Enum.map(fn {from, to, _spent} -> max(min(to, unix(now)) - max(from, start), 0) end)
    |> Enum.sum()
  end

  defp rate(segments, now) do
    [@day_s, @week_s]
    |> Enum.map(&rate_over(segments, now, &1))
    |> Enum.reject(&is_nil/1)
    |> Enum.max(fn -> nil end)
  end

  defp rate_over(segments, now, seconds) do
    case covered(segments, now, seconds) do
      covered when covered >= @enough_s ->
        round(spent_since(segments, now, seconds) * @hour / covered)

      _ ->
        nil
    end
  end

  defp usual_hour(segments, now) do
    past = DateTime.add(now, -@hour, :second)
    rate_over(segments, past, @week_s)
  end

  defp hours_left(nil, _rate), do: nil
  defp hours_left(remaining, _rate) when remaining <= 0, do: 0.0
  defp hours_left(_remaining, rate) when rate in [nil, 0], do: nil
  defp hours_left(remaining, rate), do: min(remaining / rate, 24.0 * 3650)

  defp before_reset(nil, _resets_at), do: nil
  defp before_reset(_runs_out_at, nil), do: nil
  defp before_reset(runs_out_at, resets_at), do: DateTime.compare(runs_out_at, resets_at) == :lt

  defp by_hour(segments, now) do
    for {from, to, spent} <- segments,
        hour <- div(from, @hour)..div(max(to - 1, from), @hour)//1,
        reduce: %{} do
      hours ->
        part = share({from, to, spent}, hour * @hour, min((hour + 1) * @hour, unix(now)))
        Map.update(hours, hour, part, &(&1 + part))
    end
  end

  defp reserve(hours, settings, opts) do
    demand = (opts[:active] || 0) * (opts[:costliest] || 0)
    worst = worst_window(hours, settings["intervention_hours"])
    measured = round(worst * (100 + settings["reserve_margin_percent"]) / 100)

    basis = if measured > settings["reserve_micros"], do: :measured, else: :minimum
    {max(measured, settings["reserve_micros"]) + demand, basis}
  end

  defp worst_window(hours, _length) when hours == %{}, do: 0

  defp worst_window(hours, length) do
    {first, last} = hours |> Map.keys() |> Enum.min_max()

    first..last
    |> Enum.reduce({0, 0}, fn hour, {window, worst} ->
      window = window + Map.get(hours, hour, 0) - Map.get(hours, hour - length, 0)
      {window, max(worst, window)}
    end)
    |> elem(1)
  end

  defp unix(at), do: DateTime.to_unix(at)
end
