defmodule StabileoInsights.Period do
  @moduledoc """
  The summary's window: `days` back from now (1 to 3650), `from` and `to` dates (both
  included, days in Buenos Aires as the acquisition report counts them), or `period=all`.
  """

  @max_days 3650
  @offset_seconds -3 * 3600

  def parse(params, now \\ DateTime.utc_now()) do
    now = DateTime.truncate(now, :second)

    case params do
      %{"period" => "all"} -> {:ok, %{since: nil, until: nil}}
      %{"from" => from, "to" => to} -> range(from, to, now)
      %{"days" => days} -> days(days, now)
      _ -> {:ok, %{since: DateTime.add(now, -30 * 86_400), until: nil}}
    end
  end

  defp days(value, now) do
    case Integer.parse(to_string(value)) do
      {n, ""} when n in 1..@max_days ->
        {:ok, %{since: DateTime.add(now, -n * 86_400), until: now}}

      _ ->
        invalid()
    end
  end

  defp range(from, to, now) when is_binary(from) and is_binary(to) do
    with {:ok, first} <- Date.from_iso8601(from),
         {:ok, last} <- Date.from_iso8601(to),
         true <- Date.compare(first, last) != :gt and Date.diff(last, first) < @max_days,
         true <- DateTime.compare(start_of(first), now) == :lt do
      until = last |> Date.add(1) |> start_of()

      {:ok,
       %{
         since: start_of(first),
         until: if(DateTime.compare(until, now) == :gt, do: now, else: until)
       }}
    else
      _ -> invalid()
    end
  end

  defp range(_from, _to, _now), do: invalid()

  defp start_of(date),
    do: DateTime.new!(date, ~T[00:00:00], "Etc/UTC") |> DateTime.add(-@offset_seconds)

  defp invalid,
    do:
      {:error,
       {:validation, %{period: ["must be days from 1 to 3650, from and to dates, or all"]}}}
end
