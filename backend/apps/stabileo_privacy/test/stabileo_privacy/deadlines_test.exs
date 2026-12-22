defmodule StabileoPrivacy.DeadlinesTest do
  use ExUnit.Case, async: true

  alias StabileoPrivacy.Deadlines

  test "five business days from a Friday skip the weekend and a fixed holiday, ending in Buenos Aires time" do
    assert Deadlines.default_due("erasure", ~U[2027-05-21 14:05:00Z]) == ~U[2027-06-01 02:59:59Z]
  end

  test "a request at 23:00 in Buenos Aires counts from that day, not the UTC one" do
    assert Deadlines.default_due("objection", ~U[2026-12-22 02:30:00Z]) ==
             Deadlines.default_due("objection", ~U[2026-12-21 15:00:00Z])
  end

  test "access is ten calendar days, cancellation and withdrawal seventy-two hours" do
    t = ~U[2027-03-05 10:00:00Z]
    assert Deadlines.default_due("access", t) == ~U[2027-03-15 10:00:00Z]
    assert Deadlines.default_due("cancellation", t) == ~U[2027-03-08 10:00:00Z]
    assert Deadlines.default_due("withdrawal", t) == ~U[2027-03-08 10:00:00Z]
  end

  test "fixed-date holidays are not business days" do
    refute Deadlines.business_day?(~D[2027-05-25])
    refute Deadlines.business_day?(~D[2027-07-10])
    assert Deadlines.business_day?(~D[2027-07-12])
  end

  test "cancellation and withdrawal get an acknowledgement due in 24 hours and the record in 72; the rest none" do
    received = ~U[2027-03-05 13:40:00Z]

    for kind <- ~w(cancellation withdrawal) do
      assert Deadlines.ack_due(kind, received) == ~U[2027-03-06 13:40:00Z]
      assert Deadlines.default_due(kind, received) == ~U[2027-03-08 13:40:00Z]
    end

    for kind <- ~w(erasure access objection), do: assert(Deadlines.ack_due(kind, received) == nil)
  end
end
