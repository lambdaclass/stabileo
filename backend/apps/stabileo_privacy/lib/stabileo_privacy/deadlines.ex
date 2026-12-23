defmodule StabileoPrivacy.Deadlines do
  @moduledoc """
  Internal due dates from the original reception, to be checked by whoever handles the request:
  business days skip weekends and fixed-date national holidays only, and the applicable law is
  decided per case.
  Erasure and objection: five business days (Ley 25.326, art. 16). Access: ten calendar days
  (art. 14). Cancellation and withdrawal: the identification code within twenty-four hours
  (Disposición 954/2025, art. 5), which the public form gives at once, and the written record
  within seventy-two hours (Ley 24.240, art. 10 ter). Where the GDPR applies, its month (art. 12)
  and the notice to recipients (art. 19) are checked per case.
  """

  @doc "When the acknowledgement is due: only cancellation and withdrawal have one of their own."
  def ack_due(kind, %DateTime{} = received_at) when kind in ~w(cancellation withdrawal),
    do: DateTime.add(received_at, 24 * 3600)

  def ack_due(_kind, _received_at), do: nil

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
