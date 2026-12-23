defmodule StabileoRepo.Clock do
  @moduledoc """
  The time credits are granted, started and expired at. In production it is the system clock. A
  test, or the billing demo, may change it for its own process only: `set/1` stops it at an
  instant, `shift_to/1` moves it there and lets it run on. So the moments around a period's start
  and end can be checked without waiting for them.

  Only credit timing reads it: rows still take their timestamps from the real clock.
  """

  @key {__MODULE__, :now}

  def utc_now do
    case Process.get(@key) do
      nil -> DateTime.utc_now()
      {:fixed, at} -> at
      {:offset, us} -> DateTime.add(DateTime.utc_now(), us, :microsecond)
    end
  end

  @doc "Stops this process's time at `at` until `reset/0`."
  def set(%DateTime{microsecond: {us, _precision}} = at),
    do: Process.put(@key, {:fixed, %{at | microsecond: {us, 6}}})

  @doc "Moves this process's time to `at` and lets it run on from there."
  def shift_to(%DateTime{} = at),
    do: Process.put(@key, {:offset, DateTime.diff(at, DateTime.utc_now(), :microsecond)})

  @doc "Moves this process's time by `seconds`, keeping it stopped or running as it was."
  def travel(seconds) when is_integer(seconds) do
    case Process.get(@key) do
      {:offset, _} -> shift_to(DateTime.add(utc_now(), seconds))
      _ -> set(DateTime.add(utc_now(), seconds))
    end
  end

  def reset, do: Process.delete(@key)
end
