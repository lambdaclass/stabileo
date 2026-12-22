defmodule StabileoPrivacy.Deadlines do
  @moduledoc """
  Internal due dates from the original reception, to be checked by whoever handles the request:
  business days skip weekends and fixed-date national holidays only, and the applicable law is
  decided per case.
  Erasure and objection: five business days (Ley 25.326, art. 16). Access: ten calendar days
  (art. 14). Cancellation and withdrawal: seventy-two hours for the written record (Ley 24.240,
  art. 10 ter); the reference given on reception is the identification code of Disposición 954/2025.
  """

  def default_due(kind, %DateTime{} = received_at) when kind in ~w(erasure objection),
    do: business_days(received_at, 5)

  def default_due("access", received_at), do: DateTime.add(received_at, 10 * 86_400)

  def default_due(kind, received_at) when kind in ~w(cancellation withdrawal),
    do: DateTime.add(received_at, 72 * 3600)

  @doc "The end of the n-th business day after `from`, in Buenos Aires time (UTC−3)."
  def business_days(%DateTime{} = from, n) do
    start = from |> DateTime.add(-3 * 3600) |> DateTime.to_date()
    date = Enum.reduce(1..n, start, fn _, d -> next_business_day(Date.add(d, 1)) end)
    DateTime.new!(Date.add(date, 1), ~T[02:59:59], "Etc/UTC")
  end

  @fixed_holidays [{1, 1}, {3, 24}, {4, 2}, {5, 1}, {5, 25}, {6, 20}, {7, 9}, {12, 8}, {12, 25}]

  @doc "Weekends and Argentina's fixed-date national holidays. Movable holidays and bridge days are not known here."
  def business_day?(date),
    do: Date.day_of_week(date) not in [6, 7] and {date.month, date.day} not in @fixed_holidays

  defp next_business_day(date) do
    if business_day?(date), do: date, else: next_business_day(Date.add(date, 1))
  end
end
